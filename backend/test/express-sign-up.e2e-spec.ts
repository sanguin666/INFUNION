import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { client, createTestApp, resetDatabase } from './harness.js';

/**
 * Express sign-up (Seb, 5 Dec 2026): one screen and an email code open the
 * admin at once; the community stays hidden until the legal name, tax ID
 * and document are sent from "Go live" and the superadmin approves.
 * Unfinished sign-ups get a reminder after one day and after seven.
 */
describe('Express sign-up', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  async function emailToken(email: string): Promise<string> {
    return app.get(JwtService).signAsync({ email }, { audience: 'infunion-registration', expiresIn: '2h' });
  }

  async function signUp(email = 'ana@crecerjuntos.example') {
    const res = await client(app)
      .post('/registrations/express')
      .send({
        emailToken: await emailToken(email),
        placeName: 'Asociación Crecer Juntos',
        type: 'association',
        city: 'Valencia',
        language: 'es',
        firstName: 'Ana',
        password: 'a-good-password',
        acceptAll: true,
      })
      .expect(201);
    return res.body as { poiId: string; accessToken: string };
  }

  it('refuses a sign-up without the acceptance tick', async () => {
    await client(app)
      .post('/registrations/express')
      .send({
        emailToken: await emailToken('ana@crecerjuntos.example'),
        placeName: 'Asociación Crecer Juntos',
        type: 'association',
        city: 'Valencia',
        language: 'es',
        firstName: 'Ana',
        password: 'a-good-password',
        acceptAll: false,
      })
      .expect(400);
  });

  it('opens the admin at once but keeps the community hidden until approved', async () => {
    const { poiId, accessToken } = await signUp();
    const auth = { Authorization: `Bearer ${accessToken}` };

    // The admin is in, and the setup is still to do.
    const me = await client(app).get('/auth/me').set(auth).expect(200);
    expect(JSON.stringify(me.body)).toContain(poiId);

    // Not in the public directory, nor joinable by its flyer code.
    const directory = await client(app).get('/pois').expect(200);
    expect((directory.body as { id: string }[]).map((p) => p.id)).not.toContain(poiId);

    const before = await client(app).get(`/pois/${poiId}/verification`).set(auth).expect(200);
    expect(before.body.status).toBe('not_sent');

    // The superadmin sees it as a sign-up not finished.
    const dataSource = app.get(DataSource);
    const [row] = await dataSource.query(`SELECT id, status FROM place_registrations WHERE poi_id = $1`, [poiId]);
    expect(row.status).toBe('started');

    // Go live: legal name, tax ID and document.
    await client(app)
      .post(`/pois/${poiId}/verification`)
      .set(auth)
      .field('legalName', 'Asociación Crecer Juntos')
      .field('taxId', 'G12345674')
      .attach('document', Buffer.from('%PDF-1.4\n%%EOF\n'), { filename: 'statutes.pdf', contentType: 'application/pdf' })
      .expect(201);

    const sent = await client(app).get(`/pois/${poiId}/verification`).set(auth).expect(200);
    expect(sent.body.status).toBe('checking');

    // The superadmin checks the document and approves: now visible.
    const { SuperadminService } = await import('../src/superadmin/superadmin.service.js');
    const superadmin = app.get(SuperadminService);
    const actor = {
      identity: { userId: me.body.id as string, email: 'admin@infunion.app' },
      request: { ip: '127.0.0.1', headers: {} },
    } as never;
    await superadmin.registrationDocumentChecked(actor, row.id, true);
    await superadmin.approveRegistration(actor, row.id, {});

    const after = await client(app).get(`/pois/${poiId}/verification`).set(auth).expect(200);
    expect(after.body.status).toBe('live');
    const listed = await client(app).get('/pois').expect(200);
    expect((listed.body as { id: string }[]).map((p) => p.id)).toContain(poiId);
  });

  it('reminds an unfinished sign-up after one day and after seven, then stops', async () => {
    const { poiId } = await signUp();
    const { RegistrationsService } = await import('../src/registrations/registrations.service.js');
    const registrations = app.get(RegistrationsService);
    const dataSource = app.get(DataSource);
    const reminders = async () =>
      (await dataSource.query(`SELECT reminders_sent FROM place_registrations WHERE poi_id = $1`, [poiId]))[0].reminders_sent as number;

    const day = 24 * 60 * 60 * 1000;
    await registrations.sendReminders(new Date(Date.now() + day / 2));
    expect(await reminders()).toBe(0);
    await registrations.sendReminders(new Date(Date.now() + day + 60_000));
    expect(await reminders()).toBe(1);
    await registrations.sendReminders(new Date(Date.now() + 2 * day));
    expect(await reminders()).toBe(1);
    await registrations.sendReminders(new Date(Date.now() + 7 * day + 60_000));
    expect(await reminders()).toBe(2);
    await registrations.sendReminders(new Date(Date.now() + 30 * day));
    expect(await reminders()).toBe(2);
  });
});
