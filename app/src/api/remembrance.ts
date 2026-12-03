import { apiDelete, apiGet, apiPost } from './client';
import type { RememberedPerson, RemembranceMessage } from './types';

const base = (poiId: string) => `/pois/${encodeURIComponent(poiId)}/remembrance`;

export function getRemembered(poiId: string): Promise<RememberedPerson[]> {
  return apiGet<RememberedPerson[]>(base(poiId));
}

export function getRememberedPerson(
  poiId: string,
  id: string,
): Promise<RememberedPerson & { messages: RemembranceMessage[] }> {
  return apiGet(`${base(poiId)}/${encodeURIComponent(id)}`);
}

export function leaveMessage(poiId: string, id: string, body: string): Promise<RemembranceMessage> {
  return apiPost<RemembranceMessage>(`${base(poiId)}/${encodeURIComponent(id)}/messages`, { body });
}

export function deleteMyMessage(poiId: string, messageId: string): Promise<void> {
  return apiDelete(`${base(poiId)}/messages/${encodeURIComponent(messageId)}`);
}
