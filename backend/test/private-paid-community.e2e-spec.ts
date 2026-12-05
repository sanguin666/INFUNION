import type { INestApplication } from '@nestjs/common';
import { client, createPlace, createTestApp, resetDatabase, setUpPayouts, signInWithId } from './harness.js';

/**
 * Private communities and paid membership (Seb, 5 Dec 2026): a private
 * community takes new people only with its invitation code, and nobody
 * outside reads it; a paid one lets members in once the fee is paid
 * (demo mode here: no Stripe key, the payment completes at once).
 */
describe('Private and paid communities (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let anaToken: string;
  let anaId: string;
  let luisToken: string;
  let place: { id: string; qrCodeToken: string };

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const settings = (body: Record<string, unknown>) =>
    client(app).put(`/pois/${place.id}/membership-settings`).set(as(adminToken)).send(body);
  const join = (token: string, code: string) =>
    client(app).post('/auth/me/pois').set(as(token)).send({ qrCodeToken: code, religiousConsent: true });

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    ({ token: adminToken } = await signInWithId(app, '+34600600001', 'Admin'));
    place = await createPlace(app, adminToken, 'Club Privado');
    ({ token: anaToken, userId: anaId } = await signInWithId(app, '+34600600002', 'Ana'));
    ({ token: luisToken } = await signInWithId(app, '+34600600003', 'Luis'));
  });

  afterAll(async () => {
    await app.close();
  });

  describe('private community', () => {
    it('takes new people only with the invitation code, and keeps members in', async () => {
      await join(anaToken, place.qrCodeToken).expect(201);
      const on = (await settings({ inviteOnly: true }).expect(200)).body;
      expect(on.inviteCode).toMatch(/^[A-Z2-9]{6}$/);
      expect(on.inviteLink).toContain(on.inviteCode);

      // The flyer token no longer lets someone new in…
      const refused = await join(luisToken, place.qrCodeToken).expect(403);
      expect(refused.body.message).toBe('invitation_required');
      // …but still reopens it for a member.
      await join(anaToken, place.qrCodeToken).expect(201);
      // The invitation does, typed any old way.
      const typed = `${on.inviteCode.slice(0, 3).toLowerCase()} ${on.inviteCode.slice(3)}`;
      // The app looks the code up first: it gets the code back to join with.
      const looked = await client(app).get(`/pois/qr/${encodeURIComponent(typed)}`).expect(200);
      expect(looked.body).toMatchObject({ id: place.id, qrCodeToken: on.inviteCode, inviteOnly: true });
      await join(luisToken, typed).expect(201);

      // A new code: the old one stops working.
      const fresh = (await client(app).post(`/pois/${place.id}/membership-settings/new-code`).set(as(adminToken)).expect(201)).body;
      expect(fresh.inviteCode).not.toBe(on.inviteCode);
      const { token: evaToken } = await signInWithId(app, '+34600600004', 'Eva');
      await join(evaToken, on.inviteCode).expect(404);
      await join(evaToken, fresh.inviteCode).expect(201);
    });

    it('is readable by members only, and listed nowhere', async () => {
      await client(app).post(`/pois/${place.id}/events`).set(as(adminToken)).send({ title: 'Cena', startsAt: new Date(Date.now() + 86_400_000).toISOString() }).expect(201);
      const { inviteCode } = (await settings({ inviteOnly: true }).expect(200)).body;

      await client(app).get(`/pois/${place.id}/events`).expect(403);
      await client(app).get(`/pois/${place.id}/events`).set(as(luisToken)).expect(403);
      await client(app).get(`/pois/${place.id}`).set(as(luisToken)).expect(403);
      await join(luisToken, inviteCode).expect(201);
      const events = await client(app).get(`/pois/${place.id}/events`).set(as(luisToken)).expect(200);
      expect(events.body).toHaveLength(1);
      // The team always.
      await client(app).get(`/pois/${place.id}/events`).set(as(adminToken)).expect(200);

      const all = await client(app).get('/pois').expect(200);
      expect(all.body.map((p: { id: string }) => p.id)).not.toContain(place.id);
      // The code is never sent with the community.
      const me = await client(app).get(`/pois/${place.id}`).set(as(luisToken)).expect(200);
      expect(me.body.inviteCode).toBeUndefined();
    });
  });

  describe('paid membership', () => {
    it('needs the community’s Stripe account', async () => {
      const refused = await settings({ membershipFee: 10, membershipPeriod: 'month' }).expect(409);
      expect(refused.body.message).toBe('payments_not_set_up');
    });

    it('lets a new member in once the fee is paid, and keeps earlier members free', async () => {
      await setUpPayouts(app, adminToken, place.id);
      await join(anaToken, place.qrCodeToken).expect(201);
      await settings({ membershipFee: 10, membershipPeriod: 'month', keepExistingFree: true }).expect(200);

      // Ana was there before: still free.
      await client(app).get(`/pois/${place.id}/events`).set(as(anaToken)).expect(200);
      // A guest reads nothing.
      await client(app).get(`/pois/${place.id}/events`).expect(403);

      await join(luisToken, place.qrCodeToken).expect(201);
      const unpaid = await client(app).get(`/pois/${place.id}/events`).set(as(luisToken)).expect(402);
      expect(unpaid.body.code).toBe('membership_unpaid');
      const stranger = await client(app).get(`/pois/${place.id}/membership`).set(as(adminToken)).expect(200);
      expect(stranger.body.state).toBe('ok');
      const before = await client(app).get(`/pois/${place.id}/membership`).set(as(luisToken)).expect(200);
      expect(before.body).toMatchObject({ state: 'must_pay', fee: 10, period: 'month', access: 'fee' });

      const paid = await client(app).post(`/pois/${place.id}/membership/pay`).set(as(luisToken)).expect(201);
      expect(paid.body.mode).toBe('demo');
      const after = await client(app).get(`/pois/${place.id}/membership`).set(as(luisToken)).expect(200);
      expect(after.body).toMatchObject({ state: 'ok', recurring: true });
      await client(app).get(`/pois/${place.id}/events`).set(as(luisToken)).expect(200);

      const lines = await client(app).get(`/pois/${place.id}/membership-settings/members`).set(as(adminToken)).expect(200);
      const byAccess = lines.body.map((l: { access: string; state: string }) => `${l.access}:${l.state}`).sort();
      expect(byAccess).toEqual(['fee:ok', 'free:ok', 'free:ok']);
    });

    it('asks earlier members to pay too when told so, and the team can waive it', async () => {
      await setUpPayouts(app, adminToken, place.id);
      await join(anaToken, place.qrCodeToken).expect(201);
      await settings({ membershipFee: 25, membershipPeriod: 'once', keepExistingFree: false }).expect(200);
      await client(app).get(`/pois/${place.id}/events`).set(as(anaToken)).expect(402);

      await client(app).patch(`/pois/${place.id}/membership-settings/members/${anaId}`).set(as(adminToken)).send({ offered: true }).expect(200);
      await client(app).get(`/pois/${place.id}/events`).set(as(anaToken)).expect(200);

      // Back to free: everyone in.
      await client(app).patch(`/pois/${place.id}/membership-settings/members/${anaId}`).set(as(adminToken)).send({ offered: false }).expect(200);
      await settings({ membershipFee: null, membershipPeriod: null }).expect(200);
      await client(app).get(`/pois/${place.id}/events`).set(as(anaToken)).expect(200);
    });
  });
});
