import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export class MetaGraphError extends Error {}

/**
 * The few Graph API calls we need, in one place so tests can stand in for
 * Facebook. Version from META_GRAPH_VERSION (default v25.0).
 */
@Injectable()
export class MetaGraph {
  constructor(private readonly config: ConfigService) {}

  get appId(): string | undefined {
    return this.config.get<string>('META_APP_ID')?.trim() || undefined;
  }

  get appSecret(): string | undefined {
    return this.config.get<string>('META_APP_SECRET')?.trim() || undefined;
  }

  get version(): string {
    return this.config.get<string>('META_GRAPH_VERSION')?.trim() || 'v25.0';
  }

  /** Facebook's sign-in dialog, asking for the Page and Instagram publishing permissions. */
  dialogUrl(redirectUri: string, state: string): string {
    const params = new URLSearchParams({
      client_id: this.appId ?? '',
      redirect_uri: redirectUri,
      state,
      response_type: 'code',
      scope: [
        'pages_show_list',
        'pages_read_engagement',
        'pages_manage_posts',
        'business_management',
        'instagram_basic',
        'instagram_content_publish',
      ].join(','),
    });
    return `https://www.facebook.com/${this.version}/dialog/oauth?${params.toString()}`;
  }

  async get<T>(path: string, params: Record<string, string>): Promise<T> {
    const url = `https://graph.facebook.com/${this.version}/${path.replace(/^\//, '')}?${new URLSearchParams(params).toString()}`;
    return this.read<T>(await fetch(url));
  }

  async post<T>(path: string, params: Record<string, string>): Promise<T> {
    const url = `https://graph.facebook.com/${this.version}/${path.replace(/^\//, '')}`;
    return this.read<T>(
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(params).toString(),
      }),
    );
  }

  private async read<T>(res: Response): Promise<T> {
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok || body.error) throw new MetaGraphError(body.error?.message ?? `Facebook answered ${res.status}`);
    return body as T;
  }
}
