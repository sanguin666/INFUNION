import { apiDelete, apiGet, apiPost } from './client';
import type { ShareKind } from './share';

export type SocialNetwork = 'facebook' | 'instagram';
export type PendingPage = { id: string; name: string; instagramId: string | null; instagramUsername: string | null };

/** The community's Facebook Page and Instagram (Seb, 5 Dec 2026). */
export type SocialStatus = {
  available: boolean;
  connected: { pageName: string; instagramUsername: string | null } | null;
  choosing: PendingPage[] | null;
};

export type PublishResult = { network: SocialNetwork; status: 'posted' | 'failed'; url: string | null; error: string | null };

export function getSocial(poiId: string): Promise<SocialStatus> {
  return apiGet<SocialStatus>(`/pois/${poiId}/social`);
}

export function connectSocial(poiId: string): Promise<{ url: string }> {
  return apiPost<{ url: string }>(`/pois/${poiId}/social/connect`);
}

export function chooseSocialPage(poiId: string, pageId: string): Promise<SocialStatus> {
  return apiPost<SocialStatus>(`/pois/${poiId}/social/page`, { pageId });
}

export function disconnectSocial(poiId: string): Promise<SocialStatus> {
  return apiDelete<SocialStatus>(`/pois/${poiId}/social`);
}

export function getSocialPosts(poiId: string, kind: ShareKind, id: string): Promise<PublishResult[]> {
  return apiGet<PublishResult[]>(`/pois/${poiId}/social/posts/${kind}/${id}`);
}

export function publishSocial(poiId: string, kind: ShareKind, id: string, networks: SocialNetwork[], text: string): Promise<PublishResult[]> {
  return apiPost<PublishResult[]>(`/pois/${poiId}/social/posts/${kind}/${id}`, { networks, text });
}
