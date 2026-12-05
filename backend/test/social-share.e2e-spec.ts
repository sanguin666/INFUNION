import type { INestApplication } from '@nestjs/common';
import { vi } from 'vitest';
import { client, createPlace, createTestApp, resetDatabase, signInWithId } from './harness.js';

/**
 * Sharing posts on social networks (Seb, 5 Dec 2026): a public page per
 * news post and event, the admin's share text, and posting on the
 * community's Facebook Page and Instagram (Facebook stood in for here).
 */
describe('Social sharing (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let memberToken: string;
  let place: { id: string };
  let graph: { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn> };

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    process.env.META_APP_ID = 'test-app';
    process.env.META_APP_SECRET = 'test-secret';
    process.env.ADMIN_URL = 'https://admin.example';
    app = await createTestApp();
    const { MetaGraph } = await import('../src/social/meta-graph.js');
    const real = app.get(MetaGraph);
    graph = { get: vi.fn(), post: vi.fn() };
    real.get = graph.get as typeof real.get;
    real.post = graph.post as typeof real.post;
  });

  beforeEach(async () => {
    await resetDatabase(app);
    graph.get.mockReset();
    graph.post.mockReset();
    ({ token: adminToken } = await signInWithId(app, '+34600720001', 'Admin'));
    place = await createPlace(app, adminToken, 'San Roque');
    ({ token: memberToken } = await signInWithId(app, '+34600720002', 'Ana'));
  });

  afterAll(async () => {
    delete process.env.META_APP_ID;
    delete process.env.META_APP_SECRET;
    delete process.env.ADMIN_URL;
    await app.close();
  });

  async function newsPost() {
    return (
      await client(app)
        .post(`/pois/${place.id}/announcements`)
        .set(as(adminToken))
        .send({ title: 'Christmas market', body: 'Saturday from 10, in the courtyard.' })
        .expect(201)
    ).body as { id: string };
  }

  it('gives the admin a ready text with the link to the post page', async () => {
    const post = await newsPost();
    await client(app).get(`/pois/${place.id}/share/news/${post.id}`).set(as(memberToken)).expect(403);
    const share = (await client(app).get(`/pois/${place.id}/share/news/${post.id}`).set(as(adminToken)).expect(200)).body;
    expect(share.url).toMatch(new RegExp(`/c/san-roque/news/${post.id}$`));
    expect(share.text).toContain('Christmas market');
    expect(share.text).toContain('Saturday from 10');
    expect(share.text.endsWith(share.url)).toBe(true);
    expect(share.sitePublished).toBe(false);

    // The post's page opens even before the website is online, kept out of search engines.
    const page = await client(app).get(`/c/san-roque/news/${post.id}`).expect(200);
    expect(page.text).toContain('<meta property="og:title" content="Christmas market">');
    expect(page.text).toContain('noindex');
    expect(page.text).toContain('Saturday from 10, in the courtyard.');

    await client(app).get(`/c/san-roque/news/00000000-0000-4000-8000-000000000000`).expect(404);
    await client(app).get(`/c/san-roque/other/${post.id}`).expect(404);
  });

  it('shares an event with its date and place', async () => {
    const start = new Date(Date.now() + 3 * 24 * 3600 * 1000);
    const event = (
      await client(app)
        .post(`/pois/${place.id}/events`)
        .set(as(adminToken))
        .send({ title: 'Concert', startsAt: start.toISOString(), location: 'Main hall' })
        .expect(201)
    ).body as { id: string };
    const share = (await client(app).get(`/pois/${place.id}/share/events/${event.id}`).set(as(adminToken)).expect(200)).body;
    expect(share.text).toContain('Concert\n🗓 ');
    expect(share.text).toContain('📍 Main hall');
    const page = await client(app).get(`/c/san-roque/events/${event.id}`).expect(200);
    expect(page.text).toContain('Main hall');
  });

  it('connects a Facebook Page and posts on it, once', async () => {
    const status = (await client(app).get(`/pois/${place.id}/social`).set(as(adminToken)).expect(200)).body;
    expect(status).toEqual({ available: true, connected: null, choosing: null });

    const { url } = (await client(app).post(`/pois/${place.id}/social/connect`).set(as(adminToken)).expect(201)).body;
    const state = new URL(url).searchParams.get('state');
    expect(url).toContain('facebook.com');

    // A forged state goes nowhere.
    const forged = await client(app).get(`/social/meta/callback?code=x&state=abc.def`).expect(302);
    expect(forged.headers.location).toBe('https://admin.example/');

    graph.get
      .mockResolvedValueOnce({ access_token: 'short' })
      .mockResolvedValueOnce({ access_token: 'long' })
      .mockResolvedValueOnce({
        data: [{ id: 'page1', name: 'San Roque FB', access_token: 'page-token', instagram_business_account: { id: 'ig1', username: 'sanroque' } }],
      });
    const back = await client(app).get(`/social/meta/callback?code=abc&state=${encodeURIComponent(state ?? '')}`).expect(302);
    expect(back.headers.location).toBe(`https://admin.example/poi/${place.id}/website?social=connected`);
    expect((await client(app).get(`/pois/${place.id}/social`).set(as(adminToken)).expect(200)).body.connected).toEqual({
      pageName: 'San Roque FB',
      instagramUsername: 'sanroque',
    });

    const post = await newsPost();
    graph.post.mockResolvedValueOnce({ id: 'page1_42' });
    const results = (
      await client(app)
        .post(`/pois/${place.id}/social/posts/news/${post.id}`)
        .set(as(adminToken))
        .send({ networks: ['facebook', 'instagram'] })
        .expect(201)
    ).body;
    expect(results).toEqual([
      { network: 'facebook', status: 'posted', url: 'https://www.facebook.com/page1_42', error: null },
      { network: 'instagram', status: 'failed', url: null, error: 'Instagram needs a picture' },
    ]);
    expect(graph.post).toHaveBeenCalledWith('page1/feed', expect.objectContaining({ access_token: 'page-token', link: expect.stringContaining(`/news/${post.id}`) }));

    // Already on Facebook: a second tap posts nothing there.
    graph.post.mockClear();
    await client(app).post(`/pois/${place.id}/social/posts/news/${post.id}`).set(as(adminToken)).send({ networks: ['facebook'] }).expect(201);
    expect(graph.post).not.toHaveBeenCalled();
    const history = (await client(app).get(`/pois/${place.id}/social/posts/news/${post.id}`).set(as(adminToken)).expect(200)).body;
    expect(history.map((h: { network: string; status: string }) => `${h.network}:${h.status}`)).toEqual(['facebook:posted', 'instagram:failed']);

    // The token is not stored in clear.
    const { DataSource } = await import('typeorm');
    const rows = await app.get(DataSource).query(`SELECT page_token FROM social_accounts`);
    expect(rows[0].page_token).not.toContain('page-token');

    await client(app).delete(`/pois/${place.id}/social`).set(as(adminToken)).expect(200);
    expect((await client(app).get(`/pois/${place.id}/social`).set(as(adminToken)).expect(200)).body.connected).toBeNull();
  });

  it('lets the team choose among several Pages', async () => {
    const { url } = (await client(app).post(`/pois/${place.id}/social/connect`).set(as(adminToken)).expect(201)).body;
    const state = new URL(url).searchParams.get('state') ?? '';
    graph.get
      .mockResolvedValueOnce({ access_token: 'short' })
      .mockResolvedValueOnce({ access_token: 'long' })
      .mockResolvedValueOnce({ data: [{ id: 'a', name: 'Page A' }, { id: 'b', name: 'Page B' }] });
    const back = await client(app).get(`/social/meta/callback?code=abc&state=${encodeURIComponent(state)}`).expect(302);
    expect(back.headers.location).toContain('social=choose');
    const status = (await client(app).get(`/pois/${place.id}/social`).set(as(adminToken)).expect(200)).body;
    expect(status.choosing.map((p: { name: string }) => p.name)).toEqual(['Page A', 'Page B']);

    await client(app).post(`/pois/${place.id}/social/page`).set(as(adminToken)).send({ pageId: 'zzz' }).expect(400);
    graph.get.mockResolvedValueOnce({ id: 'b', name: 'Page B', access_token: 'tok-b' });
    const chosen = (await client(app).post(`/pois/${place.id}/social/page`).set(as(adminToken)).send({ pageId: 'b' }).expect(201)).body;
    expect(chosen).toEqual({ available: true, connected: { pageName: 'Page B', instagramUsername: null }, choosing: null });
    expect(graph.get).toHaveBeenLastCalledWith('b', expect.objectContaining({ access_token: 'long' }));
  });
});
