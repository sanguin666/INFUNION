import { randomInt } from 'node:crypto';

// No 0/O, 1/I/L: a code read out loud or copied from paper stays right.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A new six-character invitation code. */
export function newInviteCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

/** As typed by someone: spaces and dashes dropped, capitals. */
export function normaliseInviteCode(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}
