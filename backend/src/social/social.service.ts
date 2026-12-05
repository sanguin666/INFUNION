import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { requireJwtSecret } from '../auth/jwt-secret.js';
import { PostShareService, type ShareKind } from '../community-site/post-share.service.js';
import { SocialAccount, type PendingPage } from './entities/social-account.entity.js';
import { SocialPost } from './entities/social-post.entity.js';
import { MetaGraph, MetaGraphError } from './meta-graph.js';
import { decryptToken, encryptToken, tokenKey } from './token-crypto.js';

export type SocialNetwork = 'facebook' | 'instagram';

export type SocialStatus = {
  /** False until META_APP_ID and META_APP_SECRET are set on the API. */
  available: boolean;
  connected: { pageName: string; instagramUsername: string | null } | null;
  /** Pages to choose from, after a sign-in that found more than one. */
  choosing: PendingPage[] | null;
};

export type PublishResult = { network: SocialNetwork; status: 'posted' | 'failed'; url: string | null; error: string | null };

type MetaPage = {
  id: string;
  name: string;
  access_token?: string;
  instagram_business_account?: { id: string; username?: string };
};

const STATE_TTL_MS = 15 * 60 * 1000;

/**
 * Posting a community's news and events on its Facebook Page and Instagram
 * (Seb, 5 Dec 2026). The team connects its Page once; then each post can
 * also go out there, ticked by hand every time. Until Meta approves the
 * app, only the app's own testers' Pages can connect.
 */
@Injectable()
export class SocialService {
  private readonly logger = new Logger(SocialService.name);

  constructor(
    @InjectRepository(SocialAccount) private readonly accounts: Repository<SocialAccount>,
    @InjectRepository(SocialPost) private readonly posts: Repository<SocialPost>,
    private readonly graph: MetaGraph,
    private readonly share: PostShareService,
    private readonly config: ConfigService,
  ) {}

  private get key(): Buffer {
    return tokenKey(this.config.get<string>('SOCIAL_TOKEN_KEY')?.trim() || requireJwtSecret(this.config));
  }

  get available(): boolean {
    return Boolean(this.graph.appId && this.graph.appSecret);
  }

  redirectUri(requestBase: string): string {
    return this.config.get<string>('META_REDIRECT_URI')?.trim() || `${requestBase}/social/meta/callback`;
  }

  /** ADMIN_URL, else the admin origin in CORS_ORIGINS, else production's. */
  adminUrl(): string {
    const configured = this.config.get<string>('ADMIN_URL')?.trim();
    if (configured) return configured.replace(/\/$/, '');
    const fromCors = (this.config.get<string>('CORS_ORIGINS') ?? '')
      .split(',')
      .map((o) => o.trim())
      .find((o) => o.includes('admin'));
    return (fromCors ?? 'https://infunion-admin.up.railway.app').replace(/\/$/, '');
  }

  async status(poiId: string): Promise<SocialStatus> {
    const account = await this.accounts.findOne({ where: { poi: { id: poiId } } });
    return {
      available: this.available,
      connected:
        account?.pageId && account.pageToken
          ? { pageName: account.pageName ?? '', instagramUsername: account.instagramUsername ?? null }
          : null,
      choosing: account?.pendingPages?.length && account.pendingUserToken ? account.pendingPages : null,
    };
  }

  // ---------- Connecting ----------

  private sign(payload: string): string {
    return createHmac('sha256', this.key).update(payload).digest('base64url');
  }

  /** Where "Connect Facebook" sends the admin. */
  connectUrl(poiId: string, userId: string, requestBase: string): { url: string } {
    if (!this.available) throw new BadRequestException('social_unavailable');
    const payload = Buffer.from(JSON.stringify({ p: poiId, u: userId, e: Date.now() + STATE_TTL_MS })).toString('base64url');
    return { url: this.graph.dialogUrl(this.redirectUri(requestBase), `${payload}.${this.sign(payload)}`) };
  }

  /** Reads the state back; null when it was tampered with or is too old. */
  readState(state: string | undefined): { poiId: string; userId: string } | null {
    const [payload, signature] = (state ?? '').split('.');
    if (!payload || !signature) return null;
    const expected = Buffer.from(this.sign(payload));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { p?: string; u?: string; e?: number };
      if (!data.p || !data.u || !data.e || data.e < Date.now()) return null;
      return { poiId: data.p, userId: data.u };
    } catch {
      return null;
    }
  }

  /**
   * Facebook sends the admin back here after sign-in. Returns where to send
   * them in the admin: the Page is connected at once when there is only one.
   */
  async callback(
    query: { code?: string; state?: string; error?: string },
    requestBase: string,
  ): Promise<string> {
    const back = (poiId: string | null, result: string) =>
      poiId ? `${this.adminUrl()}/poi/${poiId}/website?social=${result}` : `${this.adminUrl()}/`;
    const state = this.readState(query.state);
    if (!state) return back(null, 'error');
    if (query.error || !query.code) return back(state.poiId, 'cancelled');
    try {
      const short = await this.graph.get<{ access_token: string }>('oauth/access_token', {
        client_id: this.graph.appId ?? '',
        client_secret: this.graph.appSecret ?? '',
        redirect_uri: this.redirectUri(requestBase),
        code: query.code,
      });
      // A long-lived user token gives Page tokens that do not expire.
      const long = await this.graph.get<{ access_token: string }>('oauth/access_token', {
        grant_type: 'fb_exchange_token',
        client_id: this.graph.appId ?? '',
        client_secret: this.graph.appSecret ?? '',
        fb_exchange_token: short.access_token,
      });
      const pages = await this.graph.get<{ data: MetaPage[] }>('me/accounts', {
        access_token: long.access_token,
        fields: 'id,name,access_token,instagram_business_account{id,username}',
        limit: '100',
      });
      if (!pages.data.length) return back(state.poiId, 'nopage');
      if (pages.data.length === 1) {
        await this.save(state.poiId, pages.data[0]);
        return back(state.poiId, 'connected');
      }
      const account = (await this.accounts.findOne({ where: { poi: { id: state.poiId } } })) ?? this.accounts.create({ poi: { id: state.poiId } });
      account.pendingUserToken = encryptToken(long.access_token, this.key);
      account.pendingPages = pages.data.map((p) => ({
        id: p.id,
        name: p.name,
        instagramId: p.instagram_business_account?.id ?? null,
        instagramUsername: p.instagram_business_account?.username ?? null,
      }));
      await this.accounts.save(account);
      return back(state.poiId, 'choose');
    } catch (error) {
      this.logger.warn(`Facebook sign-in failed for ${state.poiId}: ${(error as Error).message}`);
      return back(state.poiId, 'error');
    }
  }

  /** The team picked one of its Pages. */
  async choose(poiId: string, pageId: string): Promise<SocialStatus> {
    const account = await this.accounts.findOne({ where: { poi: { id: poiId } } });
    if (!account?.pendingUserToken || !account.pendingPages?.some((p) => p.id === pageId)) {
      throw new BadRequestException('page_unknown');
    }
    const page = await this.graph.get<MetaPage>(pageId, {
      access_token: decryptToken(account.pendingUserToken, this.key),
      fields: 'id,name,access_token,instagram_business_account{id,username}',
    });
    await this.save(poiId, page);
    return this.status(poiId);
  }

  private async save(poiId: string, page: MetaPage): Promise<void> {
    if (!page.access_token) throw new MetaGraphError('Facebook gave no access to this Page');
    const account = (await this.accounts.findOne({ where: { poi: { id: poiId } } })) ?? this.accounts.create({ poi: { id: poiId } });
    account.pageId = page.id;
    account.pageName = page.name;
    account.pageToken = encryptToken(page.access_token, this.key);
    account.instagramId = page.instagram_business_account?.id ?? null;
    account.instagramUsername = page.instagram_business_account?.username ?? null;
    account.pendingUserToken = null;
    account.pendingPages = null;
    await this.accounts.save(account);
  }

  async disconnect(poiId: string): Promise<SocialStatus> {
    await this.accounts.delete({ poi: { id: poiId } });
    return this.status(poiId);
  }

  // ---------- Posting ----------

  /** What was already posted for this news post or event. */
  async history(poiId: string, kind: ShareKind, itemId: string): Promise<PublishResult[]> {
    const rows = await this.posts.find({ where: { poi: { id: poiId }, kind, itemId }, order: { createdAt: 'ASC' } });
    return rows.map((r) => ({ network: r.network as SocialNetwork, status: r.status, url: r.url ?? null, error: r.error ?? null }));
  }

  async publish(
    poiId: string,
    kind: ShareKind,
    itemId: string,
    input: { networks: SocialNetwork[]; text?: string },
    requestBase: string,
  ): Promise<PublishResult[]> {
    const account = await this.accounts.findOne({ where: { poi: { id: poiId } } });
    if (!account?.pageId || !account.pageToken) throw new BadRequestException('social_not_connected');
    const payload = await this.share.share(poiId, kind, itemId, requestBase);
    const text = (input.text?.trim() || payload.text).slice(0, 2200);
    const token = decryptToken(account.pageToken, this.key);
    const done = await this.history(poiId, kind, itemId);
    const results: PublishResult[] = [];
    for (const network of new Set(input.networks)) {
      // Never twice on the same network: a double tap must not post twice.
      if (done.some((d) => d.network === network && d.status === 'posted')) continue;
      let result: PublishResult;
      try {
        const url =
          network === 'facebook'
            ? await this.postFacebook(account.pageId, token, text, payload.url, payload.imageUrl)
            : await this.postInstagram(account.instagramId ?? null, token, text.replace(payload.url, '').trim(), payload.imageUrl);
        result = { network, status: 'posted', url, error: null };
      } catch (error) {
        const message = error instanceof MetaGraphError || error instanceof BadRequestException ? error.message : 'Unexpected error';
        this.logger.warn(`Posting ${kind} ${itemId} on ${network} failed: ${(error as Error).message}`);
        result = { network, status: 'failed', url: null, error: message };
      }
      await this.posts.save(
        this.posts.create({
          poi: { id: poiId },
          kind,
          itemId,
          network,
          status: result.status,
          url: result.url,
          error: result.error,
        }),
      );
      results.push(result);
    }
    return results;
  }

  private async postFacebook(pageId: string, token: string, text: string, link: string, imageUrl: string | null): Promise<string> {
    if (imageUrl) {
      const photo = await this.graph.post<{ id: string; post_id?: string }>(`${pageId}/photos`, {
        access_token: token,
        url: imageUrl,
        caption: text,
      });
      return `https://www.facebook.com/${photo.post_id ?? photo.id}`;
    }
    const post = await this.graph.post<{ id: string }>(`${pageId}/feed`, { access_token: token, message: text, link });
    return `https://www.facebook.com/${post.id}`;
  }

  private async postInstagram(instagramId: string | null, token: string, caption: string, imageUrl: string | null): Promise<string | null> {
    if (!instagramId) throw new BadRequestException('No Instagram account is linked to this Facebook Page');
    if (!imageUrl) throw new BadRequestException('Instagram needs a picture');
    const container = await this.graph.post<{ id: string }>(`${instagramId}/media`, {
      access_token: token,
      image_url: imageUrl,
      caption,
    });
    // Instagram fetches the picture first; usually ready at once.
    for (let attempt = 0; attempt < 5; attempt++) {
      const check = await this.graph.get<{ status_code?: string }>(container.id, { access_token: token, fields: 'status_code' });
      if (check.status_code === 'FINISHED' || !check.status_code) break;
      if (check.status_code === 'ERROR') throw new MetaGraphError('Instagram could not read the picture');
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    const media = await this.graph.post<{ id: string }>(`${instagramId}/media_publish`, {
      access_token: token,
      creation_id: container.id,
    });
    const link = await this.graph.get<{ permalink?: string }>(media.id, { access_token: token, fields: 'permalink' }).catch(() => ({ permalink: undefined }));
    return link.permalink ?? null;
  }
}
