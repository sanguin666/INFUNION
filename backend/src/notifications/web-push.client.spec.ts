import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import { PushSendStatus, type PushSend } from './entities/push-send.entity.js';
import { webToken } from './web-push-token.js';

const sendNotification = vi.fn();
vi.mock('web-push', () => ({ default: { sendNotification: (...args: unknown[]) => sendNotification(...args) } }));
const { WebPushClient } = await import('./web-push.client.js');

const keys = { p256dh: 'BKey', auth: 'secret' };
const live = webToken({ endpoint: 'https://fcm.googleapis.com/fcm/send/live', keys });
const gone = webToken({ endpoint: 'https://web.push.apple.com/gone', keys });

describe('WebPushClient', () => {
  it('sends the message, forgets browsers that are gone and writes every send down', async () => {
    const inserted: Partial<PushSend>[] = [];
    const sends = { insert: async (rows: Partial<PushSend>[]) => inserted.push(...rows) };
    const client = new WebPushClient(
      new ConfigService({ VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv' }),
      sends as unknown as Repository<PushSend>,
    );
    sendNotification.mockImplementation(async (subscription: { endpoint: string }) => {
      if (subscription.endpoint.endsWith('gone')) throw Object.assign(new Error('Gone'), { statusCode: 410 });
      return { statusCode: 201 };
    });
    const dead = await client.send([
      { to: live, title: 'Carmen', body: 'News', data: { poiId: 'p', screen: 'announcement', id: 'a' }, userId: 'u' },
      { to: gone, title: 'Carmen', body: 'News' },
      { to: 'WebPush[bad]', title: 'Carmen', body: 'News' },
    ]);
    expect(dead.sort()).toEqual([gone, 'WebPush[bad]'].sort());
    const [subscription, payload, options] = sendNotification.mock.calls[0];
    expect(subscription.endpoint).toContain('/live');
    expect(JSON.parse(payload)).toEqual({ title: 'Carmen', body: 'News', data: { poiId: 'p', screen: 'announcement', id: 'a' } });
    expect(options.vapidDetails.publicKey).toBe('pub');
    expect(inserted.map((r) => r.status).sort()).toEqual([PushSendStatus.DELIVERED, PushSendStatus.FAILED]);
    expect(inserted.every((r) => (r.token ?? '').length <= 200)).toBe(true);
  });
});
