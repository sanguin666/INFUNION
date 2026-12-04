import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { client, createPlace, createTestApp, resetDatabase, signInWithId } from './harness.js';
import { ExpoPushClient, type PushMessage } from '../src/notifications/expo-push.client.js';
import { RemembranceService } from '../src/remembrance/remembrance.service.js';
import { PrivacyService } from '../src/privacy/privacy.service.js';

/**
 * In memory: the team adds people the community remembers, members leave
 * them a few words, and everyone is told on the anniversary.
 */
describe('Remembrance (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let ana: { token: string; userId: string };
  let leo: { token: string; userId: string };
  let place: { id: string; qrCodeToken: string };
  let sent: PushMessage[];

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    app = await createTestApp();
    const push = app.get(ExpoPushClient);
    Object.defineProperty(push, 'enabled', { get: () => true });
    push.send = async (messages: PushMessage[]) => {
      sent.push(...messages);
      return [];
    };
  });

  beforeEach(async () => {
    sent = [];
    await resetDatabase(app);
    ({ token: adminToken } = await signInWithId(app, '+34600700001', 'Admin'));
    place = await createPlace(app, adminToken, 'Centro Social');
    await app.get(DataSource).query(`UPDATE pois SET plan = 'complete' WHERE id = $1`, [place.id]);
    await client(app)
      .post(`/pois/${place.id}/active-modules`)
      .set(as(adminToken))
      .send({ moduleType: 'remembrance', status: 'active' })
      .expect(201);
    ana = await signInWithId(app, '+34600700002', 'Ana');
    leo = await signInWithId(app, '+34600700003', 'Leo');
    for (const member of [ana, leo]) {
      await client(app).post('/auth/me/pois').set(as(member.token)).send({ qrCodeToken: place.qrCodeToken, religiousConsent: true }).expect(201);
    }
    await client(app).post('/auth/me/push-tokens').set(as(ana.token)).send({ token: 'ExponentPushToken[ana]' }).expect(204);
  });

  afterAll(async () => {
    await app.close();
  });

  const url = () => `/pois/${place.id}/remembrance`;

  it('lets only the team add people, and anyone read them', async () => {
    await client(app).post(url()).set(as(ana.token)).send({ name: 'María', diedOn: '2025-12-14' }).expect(403);
    await client(app).post(url()).send({ name: 'María', diedOn: '2025-12-14' }).expect(401);
    await client(app).post(url()).set(as(adminToken)).send({ name: 'María', diedOn: '14/12/2025' }).expect(400);
    const created = await client(app)
      .post(url())
      .set(as(adminToken))
      .send({ name: ' María García ', bornOn: '1938-03-12', diedOn: '2025-12-14', text: 'Sang in the choir.' })
      .expect(201);
    expect(created.body).toMatchObject({ name: 'María García', bornOn: '1938-03-12', diedOn: '2025-12-14', messagesOpen: true, messageCount: 0 });

    const list = await client(app).get(url()).expect(200);
    expect(list.body).toHaveLength(1);
    await client(app).patch(`${url()}/${created.body.id}`).set(as(adminToken)).send({ messagesOpen: false }).expect(200);
    const one = await client(app).get(`${url()}/${created.body.id}`).expect(200);
    expect(one.body.messagesOpen).toBe(false);
  });

  it('takes members’ messages, lets them take theirs back, and the team remove any', async () => {
    const person = (await client(app).post(url()).set(as(adminToken)).send({ name: 'José', diedOn: '2024-05-01' }).expect(201)).body;
    await client(app).post(`${url()}/${person.id}/messages`).send({ body: 'Hi' }).expect(401);
    const mine = (await client(app).post(`${url()}/${person.id}/messages`).set(as(ana.token)).send({ body: ' We miss you ' }).expect(201)).body;
    expect(mine).toMatchObject({ authorName: 'Ana', body: 'We miss you', mine: true });
    const leos = (await client(app).post(`${url()}/${person.id}/messages`).set(as(leo.token)).send({ body: 'Thank you' }).expect(201)).body;

    const seenByAna = await client(app).get(`${url()}/${person.id}`).set(as(ana.token)).expect(200);
    expect(seenByAna.body.messageCount).toBe(2);
    expect(seenByAna.body.messages.map((m: { mine: boolean }) => m.mine).sort()).toEqual([false, true]);

    // Ana can't remove Leo's words; Leo and the team can.
    await client(app).delete(`${url()}/messages/${leos.id}`).set(as(ana.token)).expect(403);
    await client(app).delete(`${url()}/messages/${mine.id}`).set(as(ana.token)).expect(200);
    await client(app).delete(`${url()}/messages/${leos.id}/as-team`).set(as(ana.token)).expect(403);
    await client(app).delete(`${url()}/messages/${leos.id}/as-team`).set(as(adminToken)).expect(200);
    expect((await client(app).get(url()).expect(200)).body[0].messageCount).toBe(0);

    // Closed to messages: refused.
    await client(app).patch(`${url()}/${person.id}`).set(as(adminToken)).send({ messagesOpen: false }).expect(200);
    await client(app).post(`${url()}/${person.id}/messages`).set(as(ana.token)).send({ body: 'Hello' }).expect(403);
  });

  it('tells members on the anniversary, once, in the morning, from a year on', async () => {
    await client(app).post(url()).set(as(adminToken)).send({ name: 'María', diedOn: '2025-12-14' }).expect(201);
    await client(app).post(url()).set(as(adminToken)).send({ name: 'Recent', diedOn: '2026-12-14' }).expect(201);
    await client(app).post(url()).set(as(adminToken)).send({ name: 'Quiet', diedOn: '2020-12-14', anniversaryReminder: false }).expect(201);
    const service = app.get(RemembranceService);

    expect(await service.sendAnniversaries(new Date('2026-12-14T07:00:00Z'))).toBe(0); // 08:00 in Madrid
    expect(await service.sendAnniversaries(new Date('2026-12-14T08:30:00Z'))).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toContain('María');
    expect(sent[0].data).toMatchObject({ screen: 'remembrance', poiId: place.id });
    expect(await service.sendAnniversaries(new Date('2026-12-14T10:00:00Z'))).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it('deletes a member’s messages with their account', async () => {
    const person = (await client(app).post(url()).set(as(adminToken)).send({ name: 'José', diedOn: '2024-05-01' }).expect(201)).body;
    await client(app).post(`${url()}/${person.id}/messages`).set(as(ana.token)).send({ body: 'We miss you' }).expect(201);
    const exported = await app.get(PrivacyService).exportFor(ana.userId);
    expect(JSON.stringify(exported)).toContain('We miss you');
    await client(app).delete('/auth/me').set(as(ana.token)).expect(204);
    expect((await client(app).get(`${url()}/${person.id}`).expect(200)).body.messages).toHaveLength(0);
  });
});
