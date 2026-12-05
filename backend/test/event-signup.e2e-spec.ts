import type { INestApplication } from '@nestjs/common';
import { client, createPlace, createTestApp, resetDatabase, setUpPayouts, signInWithId } from './harness.js';

/**
 * Event sign-up (Seb, 5 Dec 2026): a member signs up for a one-off event,
 * the limit of places holds, a paid place is paid in the app (demo mode
 * here: no Stripe key, so the payment completes at once), and the team
 * sees who's coming.
 */
describe('Event sign-up (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let anaToken: string;
  let luisToken: string;
  let place: { id: string };

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const inAWeek = () => new Date(Date.now() + 7 * 86_400_000).toISOString();
  const createEvent = async (body: Record<string, unknown>) =>
    (
      await client(app)
        .post(`/pois/${place.id}/events`)
        .set(as(adminToken))
        .send({ title: 'Annual Conference', startsAt: inAWeek(), ...body })
        .expect(201)
    ).body;
  const listed = async (id: string) =>
    (await client(app).get(`/pois/${place.id}/events`).expect(200)).body.find((e: { id: string }) => e.id === id);

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    ({ token: adminToken } = await signInWithId(app, '+34600500001', 'Admin'));
    place = await createPlace(app, adminToken, 'ULI Test');
    ({ token: anaToken } = await signInWithId(app, '+34600500002', 'Ana'));
    ({ token: luisToken } = await signInWithId(app, '+34600500003', 'Luis'));
  });

  afterAll(async () => {
    await app.close();
  });

  it('signs up, counts places, refuses when full and frees a place on cancel', async () => {
    const event = await createEvent({ signupOpen: true, capacity: 1, price: 0 });
    expect((await listed(event.id)).signup).toMatchObject({ open: true, capacity: 1, taken: 0, placesLeft: 1, payInApp: false });

    const signed = await client(app).post(`/pois/${place.id}/events/${event.id}/signup`).set(as(anaToken)).expect(201);
    expect(signed.body).toMatchObject({ state: 'going', checkout: null });
    expect((await listed(event.id)).signup).toMatchObject({ taken: 1, placesLeft: 0 });

    // Signing up twice is still one place.
    await client(app).post(`/pois/${place.id}/events/${event.id}/signup`).set(as(anaToken)).expect(201);
    const full = await client(app).post(`/pois/${place.id}/events/${event.id}/signup`).set(as(luisToken)).expect(409);
    expect(full.body.message).toBe('event_full');

    await client(app).delete(`/pois/${place.id}/events/${event.id}/signup/mine`).set(as(anaToken)).expect(200);
    const mine = await client(app).get(`/pois/${place.id}/events/${event.id}/signup/mine`).set(as(anaToken)).expect(200);
    expect(mine.body.state).toBe('cancelled');
    await client(app).post(`/pois/${place.id}/events/${event.id}/signup`).set(as(luisToken)).expect(201);

    const list = await client(app).get(`/pois/${place.id}/events/${event.id}/attendees`).set(as(adminToken)).expect(200);
    expect(list.body.map((l: { name: string; state: string }) => [l.name, l.state])).toEqual([
      ['Ana', 'cancelled'],
      ['Luis', 'going'],
    ]);
    // Only the team sees the list.
    await client(app).get(`/pois/${place.id}/events/${event.id}/attendees`).set(as(anaToken)).expect(403);
    const csv = await client(app).get(`/pois/${place.id}/events/${event.id}/attendees.csv`).set(as(adminToken)).expect(200);
    expect(csv.text).toContain('Luis');
  });

  it('needs an account, and only takes sign-ups while open', async () => {
    const event = await createEvent({ signupOpen: true });
    await client(app).post(`/pois/${place.id}/events/${event.id}/signup`).expect(401);

    const closed = await createEvent({ signupOpen: true, signupClosesAt: new Date(Date.now() - 60_000).toISOString() });
    const refused = await client(app).post(`/pois/${place.id}/events/${closed.id}/signup`).set(as(anaToken)).expect(409);
    expect(refused.body.message).toBe('signup_closed');

    const notOpen = await createEvent({});
    await client(app).post(`/pois/${place.id}/events/${notOpen.id}/signup`).set(as(anaToken)).expect(409);
  });

  it('keeps sign-up to one-off events', async () => {
    const weekly = await createEvent({ signupOpen: true, capacity: 10, recurrence: 'weekly', repeatDays: [0] });
    expect(weekly.signupOpen).toBe(false);
    expect(weekly.capacity).toBeNull();
  });

  it('takes the payment for a paid place in the app', async () => {
    const event = await createEvent({ signupOpen: true, price: 45, payInApp: true });
    // No Stripe account linked yet: nothing can be paid.
    await client(app).post(`/pois/${place.id}/events/${event.id}/signup`).set(as(anaToken)).expect(409);

    await setUpPayouts(app, adminToken, place.id);
    const signed = await client(app).post(`/pois/${place.id}/events/${event.id}/signup`).set(as(anaToken)).expect(201);
    expect(signed.body.checkout.mode).toBe('demo');
    const list = await client(app).get(`/pois/${place.id}/events/${event.id}/attendees`).set(as(adminToken)).expect(200);
    expect(list.body[0]).toMatchObject({ name: 'Ana', state: 'going', paid: 45 });

    const gifts = await client(app).get(`/pois/${place.id}/donations/mine/gifts`).set(as(anaToken)).expect(200);
    expect(gifts.body[0]).toMatchObject({ amount: 45, purpose: 'event', wantsReceipt: false });
  });
});
