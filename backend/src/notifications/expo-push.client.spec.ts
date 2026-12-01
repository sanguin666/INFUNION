import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import { ExpoPushClient } from './expo-push.client.js';
import { PushSendStatus, type PushSend } from './entities/push-send.entity.js';
import type { PushToken } from './entities/push-token.entity.js';

function pending(id: string, ticketId: string): PushSend {
  return {
    id,
    ticketId,
    token: `ExponentPushToken[${id}]`,
    status: PushSendStatus.PENDING,
    createdAt: new Date(),
    userId: null,
    poiId: null,
    error: null,
    message: null,
  };
}

describe('ExpoPushClient receipts', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('writes down delivered and failed receipts and forgets dead phones', async () => {
    const updates: [unknown, Partial<PushSend>][] = [];
    const deleted: unknown[] = [];
    const sends = { update: async (where: unknown, set: Partial<PushSend>) => updates.push([where, set]) };
    const tokens = { delete: async (where: unknown) => deleted.push(where) };
    const client = new ExpoPushClient(
      new ConfigService({}),
      sends as unknown as Repository<PushSend>,
      tokens as unknown as Repository<PushToken>,
    );
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          ta: { status: 'ok' },
          tb: { status: 'error', message: 'Unable to retrieve the FCM server key', details: { error: 'InvalidCredentials' } },
          tc: { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
          // td has no receipt yet: it stays pending.
        },
      }),
    }) as unknown as typeof fetch;
    await client.checkReceipts([pending('a', 'ta'), pending('b', 'tb'), pending('c', 'tc'), pending('d', 'td')]);
    const failed = updates.filter(([, set]) => set.status === PushSendStatus.FAILED);
    expect(failed.map(([id, set]) => [id, set.error])).toEqual([
      ['b', 'InvalidCredentials'],
      ['c', 'DeviceNotRegistered'],
    ]);
    const delivered = updates.find(([, set]) => set.status === PushSendStatus.DELIVERED);
    expect(JSON.stringify(delivered?.[0])).toContain('"a"');
    expect(JSON.stringify(delivered?.[0])).not.toContain('"d"');
    expect(JSON.stringify(deleted)).toContain('ExponentPushToken[c]');
  });
});
