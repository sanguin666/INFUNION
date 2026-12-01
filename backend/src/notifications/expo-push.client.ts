import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
export const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
// Expo has the delivery receipts a few seconds after the send; it keeps
// them a day. A minute is enough and keeps the check close to the send.
const RECEIPT_DELAY_MS = 60_000;
// How many delivery problems Technical health keeps.
const KEEP_PROBLEMS = 20;
// Expo accepts at most 100 messages per request.
const BATCH_SIZE = 100;

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  // Read by the app when the notification is tapped, to open the right
  // screen (e.g. { poiId, screen: 'announcement', id }).
  data?: Record<string, string>;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

/** A notification that did not reach a phone, as Expo or Firebase/Apple said. */
export interface PushProblem {
  at: string;
  // Expo's code: InvalidCredentials (the Firebase key is missing on
  // expo.dev), DeviceNotRegistered, MessageRateExceeded…
  error: string;
  message: string;
}

/** What Technical health shows about delivery since the server started. */
export interface PushDelivery {
  lastSentAt: string | null;
  sent: number;
  delivered: number;
  failed: number;
  problems: PushProblem[];
}

/**
 * Sends notifications through Expo's push service, which forwards them to
 * Firebase (Android) and Apple. Needs no key of its own; EXPO_ACCESS_TOKEN
 * is only required if "enhanced push security" is turned on in the Expo
 * project. PUSH_NOTIFICATIONS=off stops every send (tests, local copies of
 * real data).
 */
@Injectable()
export class ExpoPushClient {
  private readonly logger = new Logger(ExpoPushClient.name);
  private lastSentAt: string | null = null;
  private sent = 0;
  private delivered = 0;
  private failed = 0;
  private readonly problems: PushProblem[] = [];

  constructor(private readonly configService: ConfigService) {}

  get enabled(): boolean {
    return this.configService.get<string>('PUSH_NOTIFICATIONS', 'on') !== 'off';
  }

  /**
   * Sends every message and returns the tokens Expo says are dead (the app
   * was uninstalled or notifications were turned off), so the caller can
   * forget them. Never throws: a notification failing must not fail the
   * news post or reply that triggered it.
   *
   * Expo's first answer only says it took the message. Whether Firebase
   * or Apple delivered it comes in a receipt a little later: a missing
   * Firebase key (InvalidCredentials) only shows there. So a minute after
   * the send the receipts are read, problems are kept for Technical
   * health, and phones found dead then go to `onLateDead`.
   */
  async send(messages: PushMessage[], onLateDead?: (tokens: string[]) => Promise<void>): Promise<string[]> {
    if (!this.enabled || messages.length === 0) return [];
    const dead: string[] = [];
    const accessToken = this.configService.get<string>('EXPO_ACCESS_TOKEN');
    for (let i = 0; i < messages.length; i += BATCH_SIZE) {
      const batch = messages.slice(i, i + BATCH_SIZE).map((m) => ({ ...m, sound: 'default' }));
      try {
        const response = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify(batch),
        });
        if (!response.ok) {
          this.logger.warn(`Expo push refused a batch: HTTP ${response.status}`);
          continue;
        }
        const { data } = (await response.json()) as { data?: ExpoTicket[] };
        const pending = new Map<string, string>();
        this.lastSentAt = new Date().toISOString();
        (data ?? []).forEach((ticket, index) => {
          this.sent += 1;
          if (ticket.status !== 'error') {
            if (ticket.id) pending.set(ticket.id, batch[index].to);
            return;
          }
          if (ticket.details?.error === 'DeviceNotRegistered') {
            dead.push(batch[index].to);
            return;
          }
          this.failed += 1;
          this.problem(ticket.details?.error ?? 'error', ticket.message ?? 'unknown');
        });
        if (pending.size > 0) {
          setTimeout(() => {
            void this.checkReceipts(pending, accessToken, onLateDead);
          }, RECEIPT_DELAY_MS).unref?.();
        }
      } catch (error) {
        this.logger.warn(`Expo push unreachable: ${(error as Error).message}`);
        this.problem('unreachable', (error as Error).message);
      }
    }
    return dead;
  }

  delivery(): PushDelivery {
    return {
      lastSentAt: this.lastSentAt,
      sent: this.sent,
      delivered: this.delivered,
      failed: this.failed,
      problems: [...this.problems].reverse(),
    };
  }

  /** Reads the receipts of the messages Expo took (ticket id → token). */
  async checkReceipts(
    pending: Map<string, string>,
    accessToken: string | undefined,
    onLateDead?: (tokens: string[]) => Promise<void>,
  ): Promise<void> {
    try {
      const response = await fetch(EXPO_RECEIPTS_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ ids: [...pending.keys()] }),
      });
      if (!response.ok) {
        this.problem('receipts', `HTTP ${response.status}`);
        return;
      }
      const { data } = (await response.json()) as { data?: Record<string, ExpoTicket> };
      const dead: string[] = [];
      for (const [id, receipt] of Object.entries(data ?? {})) {
        if (receipt.status !== 'error') {
          this.delivered += 1;
          continue;
        }
        const code = receipt.details?.error ?? 'error';
        const token = pending.get(id);
        if (code === 'DeviceNotRegistered' && token) {
          dead.push(token);
          continue;
        }
        this.failed += 1;
        this.problem(code, receipt.message ?? 'unknown');
      }
      if (dead.length > 0 && onLateDead) await onLateDead(dead);
    } catch (error) {
      this.problem('receipts', (error as Error).message);
    }
  }

  private problem(error: string, message: string): void {
    this.logger.warn(`Expo push not delivered: ${error}: ${message}`);
    this.problems.push({ at: new Date().toISOString(), error, message: message.slice(0, 300) });
    if (this.problems.length > KEEP_PROBLEMS) this.problems.splice(0, this.problems.length - KEEP_PROBLEMS);
  }
}
