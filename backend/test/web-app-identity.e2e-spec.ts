import type { INestApplication } from '@nestjs/common';
import sharp from 'sharp';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Poi } from '../src/pois/entities/poi.entity.js';
import { client, createPlace, createTestApp, resetDatabase, signIn } from './harness.js';

// Each community's own home-screen icon and name for the web app (#374).
describe('Web app identity', () => {
  let app: INestApplication;
  let place: { id: string };

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase(app);
    const token = await signIn(app, '+34600111222');
    place = await createPlace(app, token, 'Centro Budista Valencia');
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves a manifest that opens the web app on the community', async () => {
    const res = await client(app)
      .get(`/pois/${place.id}/web-manifest`)
      .query({ origin: 'https://web.infunion.app' })
      .expect(200);
    expect(res.headers['content-type']).toContain('application/manifest+json');
    expect(res.headers['access-control-allow-origin']).toBe('*');
    const manifest = JSON.parse(res.text);
    expect(manifest.name).toBe('Centro Budista Valencia');
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.start_url).toBe(`https://web.infunion.app/?community=${place.id}`);
    expect(manifest.icons[0].src).toMatch(new RegExp(`/pois/${place.id}/app-icon/192\\.png$`));
  });

  it('refuses a missing or plain-http origin and an unknown community', async () => {
    await client(app).get(`/pois/${place.id}/web-manifest`).expect(400);
    await client(app).get(`/pois/${place.id}/web-manifest`).query({ origin: 'http://evil.example' }).expect(400);
    await client(app).get('/pois/not-a-uuid/web-manifest').query({ origin: 'https://web.infunion.app' }).expect(400);
    await client(app)
      .get('/pois/00000000-0000-4000-8000-000000000000/web-manifest')
      .query({ origin: 'https://web.infunion.app' })
      .expect(404);
  });

  it('draws the icon at each size, and none for a closed community', async () => {
    for (const file of ['180.png', '192.png', '512.png', '512-maskable.png']) {
      const res = await client(app).get(`/pois/${place.id}/app-icon/${file}`).buffer(true).expect(200);
      expect(res.headers['content-type']).toBe('image/png');
      const size = Number(file.split(/[.-]/)[0]);
      expect((await sharp(res.body as Buffer).metadata()).width).toBe(size);
    }
    await client(app).get(`/pois/${place.id}/app-icon/1000.png`).expect(404);
    await app.get(DataSource).getRepository(Poi).update(place.id, { closedAt: new Date() });
    await client(app).get(`/pois/${place.id}/app-icon/192.png`).expect(404);
  });
});
