import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

/**
 * A minimal tar (ustar) writer: enough to pack the uploaded files for the
 * nightly backup without a dependency. Regular files only; names up to
 * 255 bytes (split into prefix + name as ustar allows). The output opens
 * with any `tar` (tar -xzf once gzipped).
 */
export interface TarEntry {
  /** Path inside the archive, with forward slashes. */
  name: string;
  /** File on disk to copy in. */
  path: string;
}

const BLOCK = 512;

function octal(value: number, length: number): string {
  return value.toString(8).padStart(length - 1, '0') + '\0';
}

/** Splits a long name into ustar's prefix (155) + name (100), or null. */
export function splitName(name: string): { prefix: string; name: string } | null {
  if (Buffer.byteLength(name) <= 100) return { prefix: '', name };
  for (let cut = name.indexOf('/'); cut !== -1; cut = name.indexOf('/', cut + 1)) {
    const prefix = name.slice(0, cut);
    const rest = name.slice(cut + 1);
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(rest) <= 100 && rest) return { prefix, name: rest };
  }
  return null;
}

export function tarHeader(name: string, size: number, mtime: Date): Buffer {
  const parts = splitName(name);
  if (!parts) throw new Error(`Name too long for tar: ${name}`);
  const header = Buffer.alloc(BLOCK, 0);
  header.write(parts.name, 0, 100, 'utf8');
  header.write(octal(0o644, 8), 100, 8, 'ascii'); // mode
  header.write(octal(0, 8), 108, 8, 'ascii'); // uid
  header.write(octal(0, 8), 116, 8, 'ascii'); // gid
  header.write(octal(size, 12), 124, 12, 'ascii');
  header.write(octal(Math.floor(mtime.getTime() / 1000), 12), 136, 12, 'ascii');
  header.write('        ', 148, 8, 'ascii'); // checksum placeholder: spaces
  header.write('0', 156, 1, 'ascii'); // regular file
  header.write('ustar\0', 257, 6, 'ascii');
  header.write('00', 263, 2, 'ascii');
  header.write(parts.prefix, 345, 155, 'utf8');
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(octal(sum, 7) + ' ', 148, 8, 'ascii');
  return header;
}

/**
 * The archive as chunks. A file that vanishes or changes size while it is
 * read (deleted, or replaced by an upload) is skipped or padded, so one
 * busy file never breaks the whole backup.
 */
export async function* tarStream(entries: AsyncIterable<TarEntry> | Iterable<TarEntry>): AsyncGenerator<Buffer> {
  for await (const entry of entries) {
    let info;
    try {
      info = await stat(entry.path);
    } catch {
      continue;
    }
    if (!info.isFile() || !splitName(entry.name)) continue;
    yield tarHeader(entry.name, info.size, info.mtime);
    let written = 0;
    try {
      for await (const chunk of createReadStream(entry.path, { end: info.size - 1 }) as AsyncIterable<Buffer>) {
        if (info.size === 0) break;
        yield chunk;
        written += chunk.length;
      }
    } catch {
      // Read failed part way: fill the rest so the archive stays valid.
    }
    if (written < info.size) yield Buffer.alloc(info.size - written, 0);
    const pad = (BLOCK - (info.size % BLOCK)) % BLOCK;
    if (pad) yield Buffer.alloc(pad, 0);
  }
  yield Buffer.alloc(BLOCK * 2, 0);
}
