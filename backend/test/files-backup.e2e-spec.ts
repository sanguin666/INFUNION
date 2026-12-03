import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DiskFileStore, setFileStore } from '../src/common/storage/file-store.js';
import { createTestApp } from './harness.js';

// The nightly files backup (.github/workflows/db-backup.yml) downloads
// this archive: it must be locked, and hold every public and private file.
describe('Files backup', () => {
  let app: INestApplication;
  const token = 'x'.repeat(48);
  const roots = {
    public: mkdtempSync(join(tmpdir(), 'pub-')),
    private: mkdtempSync(join(tmpdir(), 'priv-')),
    'app-updates': mkdtempSync(join(tmpdir(), 'upd-')),
  };

  beforeAll(async () => {
    app = await createTestApp();
    const store = new DiskFileStore(roots);
    setFileStore(store);
    await store.put('public', 'poi-1/photo.jpg', Buffer.from('photo bytes'));
    await store.put('private', 'requests/doc.pdf', Buffer.from('%PDF private'));
    await store.put('private', 'app-updates/bundle.js', Buffer.from('skip me'));
  });

  afterEach(() => {
    delete process.env.BACKUP_TOKEN;
  });

  afterAll(async () => {
    setFileStore(undefined);
    await app.close();
  });

  it('does not exist without BACKUP_TOKEN', async () => {
    await request(app.getHttpServer()).get('/backup/files.tar.gz').set('Authorization', `Bearer ${token}`).expect(404);
  });

  it('refuses a wrong or missing token, and a short configured one', async () => {
    process.env.BACKUP_TOKEN = token;
    await request(app.getHttpServer()).get('/backup/files.tar.gz').expect(401);
    await request(app.getHttpServer()).get('/backup/files.tar.gz').set('Authorization', 'Bearer nope').expect(401);
    process.env.BACKUP_TOKEN = 'short';
    await request(app.getHttpServer()).get('/backup/files.tar.gz').set('Authorization', 'Bearer short').expect(401);
  });

  it('sends every public and private file as a tar.gz', async () => {
    process.env.BACKUP_TOKEN = token;
    const response = await request(app.getHttpServer())
      .get('/backup/files.tar.gz')
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const out = mkdtempSync(join(tmpdir(), 'files-out-'));
    writeFileSync(join(out, 'files.tar.gz'), response.body as Buffer);
    execFileSync('tar', ['-xzf', 'files.tar.gz'], { cwd: out });
    expect(readFileSync(join(out, 'public/poi-1/photo.jpg'), 'utf8')).toBe('photo bytes');
    expect(readFileSync(join(out, 'private/requests/doc.pdf'), 'utf8')).toBe('%PDF private');
    const listed = execFileSync('tar', ['-tzf', 'files.tar.gz'], { cwd: out, encoding: 'utf8' });
    expect(listed).not.toContain('app-updates');
  });
});
