import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { ExpoPushClient } from './expo-push.client.js';

describe('ExpoPushClient receipts', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('counts delivered receipts, keeps problems and hands back dead phones', async () => {
    const client = new ExpoPushClient(new ConfigService({}));
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          a: { status: 'ok' },
          b: { status: 'error', message: 'Unable to retrieve the FCM server key', details: { error: 'InvalidCredentials' } },
          c: { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
        },
      }),
    }) as unknown as typeof fetch;
    const dead: string[] = [];
    await client.checkReceipts(
      new Map([
        ['a', 'ExponentPushToken[a]'],
        ['b', 'ExponentPushToken[b]'],
        ['c', 'ExponentPushToken[c]'],
      ]),
      undefined,
      async (tokens) => {
        dead.push(...tokens);
      },
    );
    const delivery = client.delivery();
    expect(delivery.delivered).toBe(1);
    expect(delivery.failed).toBe(1);
    expect(delivery.problems.map((p) => p.error)).toEqual(['InvalidCredentials']);
    expect(dead).toEqual(['ExponentPushToken[c]']);
  });
});
