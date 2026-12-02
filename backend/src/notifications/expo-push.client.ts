import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, MoreThan, Not, Repository } from 'typeorm';
import { PushSend, PushSendStatus } from './entities/push-send.entity.js';
import { PushToken } from './entities/push-token.entity.js';
import { runExclusive } from '../common/locks/run-exclusive.js';
import { WebPushClient } from './web-push.client.js';
import { isWebToken } from './web-push-token.js';

export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
export const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
// Expo has the delivery receipts a few seconds after the send and keeps
// them a day. Every minute, receipts at least half a minute old are read.
const RECEIPT_SWEEP_MS = 60_000;
const RECEIPT_WAIT_MS = 30_000;
const RECEIPT_KEPT_MS = 23 * 3600_000;
// How long sends are kept, and the window Technical health counts over.
const KEEP_DAYS = 30;
const HEALTH_DAYS = 7;
// How many delivery problems Technical health shows.
const SHOW_PROBLEMS = 20;
// Expo accepts at most 100 messages per send and 1000 ids per receipt read.
const BATCH_SIZE = 100;
const RECEIPT_BATCH = 1000;
// A phone Expo says no longer has the app: not a delivery problem, the
// token is simply forgotten.
const GONE = 'DeviceNotRegistered';
// What the app reports when it could not get a token at all.
export const REGISTRATION_FAILED = 'RegistrationFailed';
// At most this many registration failures an hour, so the open route
// can't fill the table.
const REGISTRATION_FAILURES_PER_HOUR = 60;

/**
 * The Expo project of the app in the stores and the APK (project infunion
 * under sanguin666, recreated on 1 Dec 2026 with Firebase infunion-e93ad).
 * Phones registering from any other build are left out. EXPO_PROJECT_ID
 * overrides it; outside production, with no override, every phone counts.
 */
export const CURRENT_EXPO_PROJECT_ID = 'b3982ab7-d72b-4621-b7ca-c3f30096a392';

/** Whether a phone registering with this project id belongs to the current app. */
export function acceptsPushProject(expected: string | undefined, given: string | undefined): boolean {
  return !expected || given === expected;
}

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  // Read by the app when the notification is tapped, to open the right
  // screen (e.g. { poiId, screen: 'announcement', id }).
  data?: Record<string, string>;
}

/** Whose phone a message goes to, kept with the send (never sent to Expo). */
export interface PushRecipient {
  userId?: string | null;
  poiId?: string | null;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  // Besides `error`, Firebase's or Apple's own answer can be there (e.g.
  // `fcm`), which is what says why a DeveloperError happened.
  details?: { error?: string; [service: string]: unknown };
}

/** Expo's message plus whatever else the receipt says, for Technical health. */
function describe(receipt: ExpoTicket): string {
  const { error: _code, ...rest } = receipt.details ?? {};
  const extra = Object.keys(rest).length > 0 ? ` ${JSON.stringify(rest)}` : '';
  return `${receipt.message ?? 'unknown'}${extra}`.slice(0, 300);
}

/** A notification that did not reach a phone, or a phone that could not register. */
export interface PushProblem {
  at: string;
  // Expo's code: InvalidCredentials (the Firebase key is missing on
  // expo.dev), MessageRateExceeded…, or RegistrationFailed from the app.
  error: string;
  message: string;
}

/** What Technical health shows about delivery over the last days. */
export interface PushDelivery {
  days: number;
  lastSentAt: string | null;
  sent: number;
  delivered: number;
  pending: number;
  failed: number;
  problems: PushProblem[];
}

/** One recent notification to a person's phone, for the superadmin's account view. */
export interface PushSendView {
  at: string;
  status: PushSendStatus;
  error: string | null;
}

/**
 * Sends notifications through Expo's push service, which forwards them to
 * Firebase (Android) and Apple. Needs no key of its own; EXPO_ACCESS_TOKEN
 * is only required if "enhanced push security" is turned on in the Expo
 * project. PUSH_NOTIFICATIONS=off stops every send (tests, local copies of
 * real data).
 *
 * Every message is written down (push_sends) with what became of it, so
 * Technical health tells the truth across deploys and copies of the API.
 */
@Injectable()
export class ExpoPushClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExpoPushClient.name);
  private sweep?: NodeJS.Timeout;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(PushSend) private readonly sends: Repository<PushSend>,
    @InjectRepository(PushToken) private readonly tokens: Repository<PushToken>,
    private readonly webPush: WebPushClient,
  ) {}

  /** The Expo project phones must come from, or undefined to take any. */
  get projectId(): string | undefined {
    const configured = this.configService.get<string>('EXPO_PROJECT_ID');
    if (configured) return configured === 'any' ? undefined : configured;
    return this.configService.get<string>('NODE_ENV') === 'production' ? CURRENT_EXPO_PROJECT_ID : undefined;
  }

  get enabled(): boolean {
    return this.configService.get<string>('PUSH_NOTIFICATIONS', 'on') !== 'off';
  }

  onModuleInit(): void {
    // Tests read receipts themselves.
    if (this.configService.get<string>('NODE_ENV') === 'test') return;
    // Every copy of the API ticks; one at a time reads the receipts.
    this.sweep = setInterval(() => {
      runExclusive(this.sends.manager.connection, 'push-receipts', () => this.readDueReceipts()).catch(
        (error: Error) => this.logger.error(`Push receipts failed: ${error.message}`),
      );
    }, RECEIPT_SWEEP_MS);
    this.sweep.unref?.();
  }

  onModuleDestroy(): void {
    if (this.sweep) clearInterval(this.sweep);
  }

  /**
   * Sends every message and returns the tokens Expo says are dead (the app
   * was uninstalled or notifications were turned off), so the caller can
   * forget them. Never throws: a notification failing must not fail the
   * news post or reply that triggered it.
   *
   * Expo's first answer only says it took the message. Whether Firebase
   * or Apple delivered it comes in a receipt a little later: a missing
   * Firebase key (InvalidCredentials) only shows there. The sweep reads
   * those receipts and forgets phones found dead then.
   */
  async send(messages: (PushMessage & PushRecipient)[]): Promise<string[]> {
    if (!this.enabled || messages.length === 0) return [];
    // The installed web app's browsers go straight to their push services.
    const web = messages.filter((m) => isWebToken(m.to));
    const phones = messages.filter((m) => !isWebToken(m.to));
    const dead = await this.webPush.send(web);
    for (let i = 0; i < phones.length; i += BATCH_SIZE) {
      await this.sendBatch(phones.slice(i, i + BATCH_SIZE), dead, true);
    }
    return dead;
  }

  /**
   * One request to Expo. Expo refuses a whole request whose phones belong
   * to different Expo projects (PUSH_TOO_MANY_EXPERIENCE_IDS): exactly
   * what happened after the app moved from the ansae project to infunion
   * on 11 Nov 2026, with old phones still registered next to new ones, so
   * nothing reached anyone (Seb, 1 Dec 2026). The refusal lists which
   * phone is in which project; each group is then sent on its own.
   */
  private async sendBatch(
    batch: (PushMessage & PushRecipient)[],
    dead: string[],
    mayRegroup: boolean,
  ): Promise<void> {
    const accessToken = this.configService.get<string>('EXPO_ACCESS_TOKEN');
    const rows: Partial<PushSend>[] = [];
    const row = (m: PushRecipient & PushMessage, status: PushSendStatus, rest: Partial<PushSend> = {}) =>
      rows.push({ userId: m.userId ?? null, poiId: m.poiId ?? null, token: m.to, status, ...rest });
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(batch.map(({ to, title, body, data }) => ({ to, title, body, data, sound: 'default' }))),
      });
      if (!response.ok) {
        const refusal = (await response.json().catch(() => null)) as {
          errors?: { code?: string; message?: string; details?: unknown }[];
        } | null;
        const first = refusal?.errors?.[0];
        const groups = projectGroups(first?.details);
        if (mayRegroup && first?.code === 'PUSH_TOO_MANY_EXPERIENCE_IDS' && groups.length > 1) {
          const placed = new Set(groups.flat());
          const rest = batch.filter((m) => !placed.has(m.to));
          for (const tokens of [...groups, ...(rest.length ? [rest.map((m) => m.to)] : [])]) {
            const group = batch.filter((m) => tokens.includes(m.to));
            if (group.length > 0) await this.sendBatch(group, dead, false);
          }
          return;
        }
        const code = first?.code ?? `HTTP ${response.status}`;
        this.logger.warn(`Expo push refused a batch: ${code}: ${first?.message ?? ''}`);
        batch.forEach((m) =>
          row(m, PushSendStatus.FAILED, {
            error: code.slice(0, 60),
            message: (first?.message ?? `HTTP ${response.status}`).slice(0, 300),
          }),
        );
      } else {
        const { data } = (await response.json()) as { data?: ExpoTicket[] };
        batch.forEach((m, index) => {
          const ticket = data?.[index];
          if (ticket && ticket.status !== 'error') {
            row(m, PushSendStatus.PENDING, { ticketId: ticket.id ?? null });
            return;
          }
          const error = ticket?.details?.error ?? 'error';
          if (error === GONE) dead.push(m.to);
          else this.logger.warn(`Expo push not taken: ${error}: ${ticket?.message ?? 'no ticket'}`);
          row(m, PushSendStatus.FAILED, { error, message: (ticket?.message ?? 'no ticket').slice(0, 300) });
        });
      }
    } catch (error) {
      this.logger.warn(`Expo push unreachable: ${(error as Error).message}`);
      batch.forEach((m) =>
        row(m, PushSendStatus.FAILED, { error: 'Unreachable', message: (error as Error).message.slice(0, 300) }),
      );
    }
    await this.sends.insert(rows).catch((error: Error) => this.logger.warn(`Push log failed: ${error.message}`));
  }

  /** Reads the receipts that are due, gives up on very old ones, and drops month-old sends. */
  async readDueReceipts(now = new Date()): Promise<void> {
    const due = await this.sends.find({
      where: {
        status: PushSendStatus.PENDING,
        ticketId: Not(IsNull()),
        createdAt: LessThan(new Date(now.getTime() - RECEIPT_WAIT_MS)),
      },
      order: { createdAt: 'ASC' },
      take: RECEIPT_BATCH,
    });
    const fresh = due.filter((s) => s.createdAt.getTime() > now.getTime() - RECEIPT_KEPT_MS);
    const stale = due.filter((s) => s.createdAt.getTime() <= now.getTime() - RECEIPT_KEPT_MS);
    if (stale.length > 0) {
      await this.sends.update(
        { id: In(stale.map((s) => s.id)) },
        { status: PushSendStatus.FAILED, error: 'NoReceipt', message: 'Expo never gave a receipt' },
      );
    }
    if (fresh.length > 0) await this.checkReceipts(fresh);
    await this.sends.delete({ createdAt: LessThan(new Date(now.getTime() - KEEP_DAYS * 86_400_000)) });
  }

  /** Asks Expo what became of these sends, and writes it down. */
  async checkReceipts(pending: PushSend[]): Promise<void> {
    const accessToken = this.configService.get<string>('EXPO_ACCESS_TOKEN');
    const byTicket = new Map(pending.filter((s) => s.ticketId).map((s) => [s.ticketId!, s]));
    if (byTicket.size === 0) return;
    let data: Record<string, ExpoTicket> | undefined;
    try {
      const response = await fetch(EXPO_RECEIPTS_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ ids: [...byTicket.keys()] }),
      });
      if (!response.ok) {
        this.logger.warn(`Expo receipts refused: HTTP ${response.status}`);
        return;
      }
      ({ data } = (await response.json()) as { data?: Record<string, ExpoTicket> });
    } catch (error) {
      this.logger.warn(`Expo receipts unreachable: ${(error as Error).message}`);
      return;
    }
    const delivered: string[] = [];
    const dead: string[] = [];
    // A receipt not there yet stays pending for the next sweep.
    for (const [ticketId, receipt] of Object.entries(data ?? {})) {
      const send = byTicket.get(ticketId);
      if (!send) continue;
      if (receipt.status !== 'error') {
        delivered.push(send.id);
        continue;
      }
      const error = receipt.details?.error ?? 'error';
      if (error === GONE && send.token) dead.push(send.token);
      else this.logger.warn(`Expo push not delivered: ${error}: ${describe(receipt)}`);
      await this.sends.update(send.id, {
        status: PushSendStatus.FAILED,
        error,
        message: describe(receipt),
      });
    }
    if (delivered.length > 0) await this.sends.update({ id: In(delivered) }, { status: PushSendStatus.DELIVERED });
    if (dead.length > 0) await this.tokens.delete({ token: In(dead) });
  }

  /**
   * A phone whose app could not get a push token (no Firebase in the
   * build, Google Play services missing, no network…): the app says why,
   * so Technical health shows it instead of the phone being silently
   * left out.
   */
  async recordRegistrationFailure(reason: string, userId: string | null): Promise<void> {
    const lastHour = await this.sends.count({
      where: { error: REGISTRATION_FAILED, createdAt: MoreThan(new Date(Date.now() - 3600_000)) },
    });
    if (lastHour >= REGISTRATION_FAILURES_PER_HOUR) return;
    await this.sends.insert({
      userId,
      poiId: null,
      token: null,
      status: PushSendStatus.FAILED,
      error: REGISTRATION_FAILED,
      message: reason.slice(0, 300),
    });
  }

  async delivery(now = new Date()): Promise<PushDelivery> {
    const since = new Date(now.getTime() - HEALTH_DAYS * 86_400_000);
    const counts = (await this.sends
      .createQueryBuilder('s')
      .select('s.status', 'status')
      .addSelect('COUNT(*)::int', 'n')
      .addSelect('MAX(s.created_at)', 'last')
      .where('s.created_at > :since', { since })
      .andWhere('s.token IS NOT NULL')
      .andWhere('(s.error IS NULL OR s.error <> :gone)', { gone: GONE })
      .groupBy('s.status')
      .getRawMany()) as { status: PushSendStatus; n: number; last: Date | null }[];
    const count = (status: PushSendStatus) => counts.find((c) => c.status === status)?.n ?? 0;
    const last = counts
      .map((c) => (c.last ? new Date(c.last) : null))
      .filter((d): d is Date => !!d)
      .sort((a, b) => b.getTime() - a.getTime())[0];
    const problems = await this.sends.find({
      where: { status: PushSendStatus.FAILED, error: Not(GONE), createdAt: MoreThan(since) },
      order: { createdAt: 'DESC' },
      take: SHOW_PROBLEMS,
    });
    return {
      days: HEALTH_DAYS,
      lastSentAt: last ? last.toISOString() : null,
      sent: count(PushSendStatus.PENDING) + count(PushSendStatus.DELIVERED) + count(PushSendStatus.FAILED),
      delivered: count(PushSendStatus.DELIVERED),
      pending: count(PushSendStatus.PENDING),
      failed: count(PushSendStatus.FAILED),
      problems: problems.map((p) => ({
        at: p.createdAt.toISOString(),
        error: p.error ?? 'error',
        message: p.message ?? '',
      })),
    };
  }

  /** The last notifications to a person's phones (and failed registrations), newest first. */
  async recentFor(userId: string, take = 5): Promise<PushSendView[]> {
    const rows = await this.sends.find({ where: { userId }, order: { createdAt: 'DESC' }, take });
    return rows.map((r) => ({ at: r.createdAt.toISOString(), status: r.status, error: r.error }));
  }
}

/** Expo's refusal details: { "@owner/project": [tokens…], … } → the token groups. */
function projectGroups(details: unknown): string[][] {
  if (!details || typeof details !== 'object') return [];
  return Object.values(details as Record<string, unknown>).filter(
    (v): v is string[] => Array.isArray(v) && v.every((t) => typeof t === 'string'),
  );
}
