import { timingSafeEqual } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { ConflictException, Controller, Get, Headers, Logger, NotFoundException, Res, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { DiskFileStore, fileStore, type FileArea } from '../common/storage/file-store.js';
import { tarStream, type TarEntry } from './tar.js';

/**
 * The nightly copy of uploaded files (page images, avatars, voice
 * messages, request documents), fetched by .github/workflows/db-backup.yml
 * next to the database dump, so files on the Railway volume are no longer
 * the only copy.
 *
 * Off unless BACKUP_TOKEN is set (then: 404, as if it did not exist).
 * Asked with `Authorization: Bearer <BACKUP_TOKEN>`. Once files live in a
 * bucket (S3_BUCKET), the bucket keeps them and this answers 409.
 * App updates are left out: the app-update workflow can publish them again.
 */
const AREAS: FileArea[] = ['public', 'private'];

export function tokenMatches(expected: string, header: string | undefined): boolean {
  const given = header?.startsWith('Bearer ') ? header.slice(7) : '';
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

@Controller('backup')
export class BackupController {
  private readonly logger = new Logger('FilesBackup');

  constructor(private readonly config: ConfigService) {}

  @Get('files.tar.gz')
  async files(@Headers('authorization') authorization: string | undefined, @Res() response: Response): Promise<void> {
    const expected = this.config.get<string>('BACKUP_TOKEN')?.trim();
    if (!expected) throw new NotFoundException();
    // A short token could be guessed: refuse to run with one.
    if (expected.length < 32 || !tokenMatches(expected, authorization)) throw new UnauthorizedException();
    const store = fileStore();
    if (!(store instanceof DiskFileStore)) {
      throw new ConflictException('Files are kept in the bucket; nothing to back up here');
    }
    response.setHeader('Content-Type', 'application/gzip');
    response.setHeader('Content-Disposition', 'attachment; filename="infunion-files.tar.gz"');
    response.setHeader('Cache-Control', 'no-store');
    let count = 0;
    const entries = async function* (): AsyncGenerator<TarEntry> {
      for (const area of AREAS) {
        for await (const key of store.list(area)) {
          // app-updates sits inside the private folder by default.
          if (area === 'private' && key.startsWith('app-updates/')) continue;
          const path = store.path(area, key);
          if (!path) continue;
          count++;
          yield { name: `${area}/${key}`, path };
        }
      }
    };
    try {
      await pipeline(Readable.from(tarStream(entries())), createGzip(), response);
      this.logger.log(`Sent ${count} file(s)`);
    } catch (error) {
      this.logger.error(`Files backup stopped: ${(error as Error).message}`);
      response.destroy();
    }
  }
}
