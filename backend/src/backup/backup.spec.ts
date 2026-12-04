import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { splitName, tarStream } from './tar.js';
import { tokenMatches } from './backup.controller.js';

async function collect(stream: AsyncIterable<Buffer>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

describe('files backup tar', () => {
  it('writes an archive that tar can extract, byte for byte', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tar-src-'));
    mkdirSync(join(dir, 'poi'));
    const big = Buffer.alloc(70_000, 7);
    writeFileSync(join(dir, 'poi', 'photo.jpg'), big);
    writeFileSync(join(dir, 'empty.txt'), '');
    writeFileSync(join(dir, 'odd.txt'), 'abc');
    const longDir = 'd'.repeat(120);
    const archive = await collect(
      tarStream([
        { name: 'public/poi/photo.jpg', path: join(dir, 'poi', 'photo.jpg') },
        { name: 'public/empty.txt', path: join(dir, 'empty.txt') },
        { name: `private/${longDir}/odd.txt`, path: join(dir, 'odd.txt') },
        { name: 'public/gone.txt', path: join(dir, 'missing.txt') },
      ]),
    );
    expect(archive.length % 512).toBe(0);
    const out = mkdtempSync(join(tmpdir(), 'tar-out-'));
    const file = join(out, 'a.tar');
    writeFileSync(file, archive);
    execFileSync('tar', ['-xf', file, '-C', out]);
    expect(readFileSync(join(out, 'public/poi/photo.jpg')).equals(big)).toBe(true);
    expect(readFileSync(join(out, 'public/empty.txt')).length).toBe(0);
    expect(readFileSync(join(out, `private/${longDir}/odd.txt`), 'utf8')).toBe('abc');
    const listed = execFileSync('tar', ['-tf', file], { encoding: 'utf8' });
    expect(listed).not.toContain('gone.txt');
  });

  it('splits long names and refuses impossible ones', () => {
    expect(splitName('a/b')).toEqual({ prefix: '', name: 'a/b' });
    expect(splitName(`${'p'.repeat(120)}/f.jpg`)).toEqual({ prefix: 'p'.repeat(120), name: 'f.jpg' });
    expect(splitName('x'.repeat(300))).toBeNull();
  });

  it('only accepts the exact bearer token', () => {
    const token = 't'.repeat(40);
    expect(tokenMatches(token, `Bearer ${token}`)).toBe(true);
    expect(tokenMatches(token, token)).toBe(false);
    expect(tokenMatches(token, `Bearer ${token}x`)).toBe(false);
    expect(tokenMatches(token, undefined)).toBe(false);
  });
});
