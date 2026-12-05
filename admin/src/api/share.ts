import { apiGet } from './client';

export type ShareKind = 'news' | 'events';

/** A news post or event's ready-made text and link, for the "Share it" panel. */
export type SharePayload = {
  url: string;
  title: string;
  text: string;
  imageUrl: string | null;
  sitePublished: boolean;
};

export function getShare(poiId: string, kind: ShareKind, id: string): Promise<SharePayload> {
  return apiGet<SharePayload>(`/pois/${poiId}/share/${kind}/${id}`);
}
