import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import webpush from 'web-push';
import { PushSend, PushSendStatus } from './entities/push-send.entity.js';
import { readWebToken } from './web-push-token.js';
import type { PushMessage, PushRecipient } from './expo-push.client.js';

// How long a push service keeps a notification for a phone that is off.
const TTL_SECONDS = 24 * 3600;
// Several at a time, not thousands at once.
const PARALLEL = 20;

interface Keys {
  publicKey: string;
  privateKey: string;
}

/**
 * Notifications to the installed web app (PWA, Seb, 2 Dec 2026): Chrome,
 * Edge, Firefox through their push services, and iPhones (iOS 16.4+) once
 * the app is on the home screen. Sent straight from here with the
 * `web-push` library, signed with a VAPID key pair: VAPID_PUBLIC_KEY and
 * VAPID_PRIVATE_KEY when set, otherwise a pair the API made once and kept
 * in web_push_keys. A push service answers at once, so a send is written
 * down as delivered or failed with no receipt to wait for.
 */
@Injectable()
export class WebPushClient {
  private readonly logger = new Logger(WebPushClient.name);
  private keys?: Promise<Keys>;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(PushSend) private readonly sends: Repository<PushSend>,
  ) {}

  /** The public key browsers subscribe with. */
  async publicKey(): Promise<string> {
    return (await this.loadKeys()).publicKey;
  }

  private loadKeys(): Promise<Keys> {
    this.keys ??= this.findOrMakeKeys().catch((error: Error) => {
      this.keys = undefined;
      throw error;
    });
    return this.keys;
  }

  private async findOrMakeKeys(): Promise<Keys> {
    const publicKey = this.configService.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = this.configService.get<string>('VAPID_PRIVATE_KEY');
    if (publicKey && privateKey) return { publicKey, privateKey };
    const db = this.sends.manager;
    const made = webpush.generateVAPIDKeys();
    // Every copy of the API may get here first: the first pair written wins.
    await db.query(
      `INSERT INTO "web_push_keys" ("id", "public_key", "private_key") VALUES (1, $1, $2) ON CONFLICT ("id") DO NOTHING`,
      [made.publicKey, made.privateKey],
    );
    const [row] = (await db.query(`SELECT "public_key", "private_key" FROM "web_push_keys" WHERE "id" = 1`)) as {
      public_key: string;
      private_key: string;
    }[];
    return { publicKey: row.public_key, privateKey: row.private_key };
  }

  private get subject(): string {
    return this.configService.get<string>('VAPID_SUBJECT', 'mailto:support@infunion.app');
  }

  /** Sends each message; returns the tokens whose browser is gone. Never throws. */
  async send(messages: (PushMessage & PushRecipient)[]): Promise<string[]> {
    if (messages.length === 0) return [];
    let keys: Keys;
    try {
      keys = await this.loadKeys();
    } catch (error) {
      this.logger.warn(`Web push keys unavailable: ${(error as Error).message}`);
      return [];
    }
    const dead: string[] = [];
    const rows: Partial<PushSend>[] = [];
    const row = (m: PushMessage & PushRecipient, status: PushSendStatus, error?: string, message?: string) =>
      rows.push({
        userId: m.userId ?? null,
        poiId: m.poiId ?? null,
        // push_sends keeps 200 characters: enough to tell the browser apart.
        token: m.to.slice(0, 200),
        status,
        error: error?.slice(0, 60) ?? null,
        message: message?.slice(0, 300) ?? null,
      });

    const one = async (m: PushMessage & PushRecipient) => {
      const subscription = readWebToken(m.to);
      if (!subscription) {
        dead.push(m.to);
        return;
      }
      try {
        await webpush.sendNotification(
          subscription,
          JSON.stringify({ title: m.title, body: m.body, data: m.data ?? {} }),
          {
            TTL: TTL_SECONDS,
            urgency: 'high',
            vapidDetails: { subject: this.subject, publicKey: keys.publicKey, privateKey: keys.privateKey },
          },
        );
        row(m, PushSendStatus.DELIVERED);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // 404 / 410: the browser unsubscribed or the app was removed.
        if (status === 404 || status === 410) {
          dead.push(m.to);
          row(m, PushSendStatus.FAILED, 'DeviceNotRegistered', 'The browser no longer has the app');
          return;
        }
        const text = (error as { body?: string }).body || (error as Error).message;
        this.logger.warn(`Web push not delivered: ${status ?? 'unreachable'}: ${text}`);
        row(m, PushSendStatus.FAILED, status ? `WebPush ${status}` : 'Unreachable', text);
      }
    };

    for (let i = 0; i < messages.length; i += PARALLEL) {
      await Promise.all(messages.slice(i, i + PARALLEL).map(one));
    }
    if (rows.length > 0) {
      await this.sends.insert(rows).catch((error: Error) => this.logger.warn(`Push log failed: ${error.message}`));
    }
    return dead;
  }
}
