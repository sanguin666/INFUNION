import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import { ExpoPushClient, acceptsPushProject } from './expo-push.client.js';
import { PushSendStatus, type PushSend } from './entities/push-send.entity.js';
import type { PushToken } from './entities/push-token.entity.js';
import type { WebPushClient } from './web-push.client.js';

const noWeb = { send: async () => [] } as unknown as WebPushClient;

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
      noWeb,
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
  it('sends phones of different Expo projects separately when Expo refuses the mix', async () => {
    const inserted: Partial<PushSend>[] = [];
    const sends = { insert: async (rows: Partial<PushSend>[]) => inserted.push(...rows) };
    const client = new ExpoPushClient(
      new ConfigService({}),
      sends as unknown as Repository<PushSend>,
      {} as Repository<PushToken>,
      noWeb,
    );
    const requests: string[][] = [];
    global.fetch = vi.fn(async (_url: string, init: { body: string }) => {
      const to = (JSON.parse(init.body) as { to: string }[]).map((m) => m.to);
      requests.push(to);
      if (to.length > 1 && to.includes('ExponentPushToken[old]')) {
        return {
          ok: false,
          status: 400,
          json: async () => ({
            errors: [
              {
                code: 'PUSH_TOO_MANY_EXPERIENCE_IDS',
                message: 'All push notification messages in the same request must be for the same project',
                details: { '@sanguin666/ansae': ['ExponentPushToken[old]'], '@sanguin666/infunion': ['ExponentPushToken[new]'] },
              },
            ],
          }),
        };
      }
      return { ok: true, json: async () => ({ data: to.map((t) => ({ status: 'ok', id: `ticket-${t}` })) }) };
    }) as unknown as typeof fetch;
    const message = (to: string) => ({ to, title: 'KMC Valencia', body: 'Hola' });
    await client.send([message('ExponentPushToken[old]'), message('ExponentPushToken[new]')]);
    expect(requests).toEqual([
      ['ExponentPushToken[old]', 'ExponentPushToken[new]'],
      ['ExponentPushToken[old]'],
      ['ExponentPushToken[new]'],
    ]);
    expect(inserted.map((r) => [r.token, r.status])).toEqual([
      ['ExponentPushToken[old]', PushSendStatus.PENDING],
      ['ExponentPushToken[new]', PushSendStatus.PENDING],
    ]);
  });
});

describe('acceptsPushProject', () => {
  it('keeps phones of the current Expo project only, or any when none is set', () => {
    expect(acceptsPushProject('p-new', 'p-new')).toBe(true);
    expect(acceptsPushProject('p-new', 'p-old')).toBe(false);
    // Older builds send no project at all.
    expect(acceptsPushProject('p-new', undefined)).toBe(false);
    expect(acceptsPushProject(undefined, undefined)).toBe(true);
  });
});

describe('ExpoPushClient with the installed web app', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('sends browsers through web push and only phones to Expo', async () => {
    const webSent: string[] = [];
    const web = {
      send: async (messages: { to: string }[]) => {
        webSent.push(...messages.map((m) => m.to));
        return ['WebPush[gone]'];
      },
    } as unknown as WebPushClient;
    const sends = { insert: async () => undefined };
    const client = new ExpoPushClient(
      new ConfigService({}),
      sends as unknown as Repository<PushSend>,
      {} as Repository<PushToken>,
      web,
    );
    const expoSent: string[] = [];
    global.fetch = vi.fn(async (_url: string, init: { body: string }) => {
      const to = (JSON.parse(init.body) as { to: string }[]).map((m) => m.to);
      expoSent.push(...to);
      return { ok: true, json: async () => ({ data: to.map(() => ({ status: 'ok', id: 't' })) }) };
    }) as unknown as typeof fetch;
    const dead = await client.send([
      { to: 'ExponentPushToken[a]', title: 'T', body: 'B' },
      { to: 'WebPush[gone]', title: 'T', body: 'B' },
    ]);
    expect(expoSent).toEqual(['ExponentPushToken[a]']);
    expect(webSent).toEqual(['WebPush[gone]']);
    expect(dead).toEqual(['WebPush[gone]']);
  });
});
