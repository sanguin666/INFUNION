import { apiDelete, apiGet, apiPatch, apiPost, apiPostForm } from './client';
import type { RememberedPerson, RemembranceMessage } from './types';

export type RememberedPersonInput = {
  name: string;
  bornOn: string | null;
  diedOn: string;
  text: string | null;
  messagesOpen: boolean;
  anniversaryReminder: boolean;
};

const base = (poiId: string) => `/pois/${poiId}/remembrance`;

export function getRemembered(poiId: string): Promise<RememberedPerson[]> {
  return apiGet<RememberedPerson[]>(base(poiId));
}

export function getRememberedPerson(
  poiId: string,
  id: string,
): Promise<RememberedPerson & { messages: RemembranceMessage[] }> {
  return apiGet(`${base(poiId)}/${id}`);
}

export function createRemembered(poiId: string, body: RememberedPersonInput): Promise<RememberedPerson> {
  return apiPost<RememberedPerson>(base(poiId), body);
}

export function updateRemembered(poiId: string, id: string, body: Partial<RememberedPersonInput>): Promise<RememberedPerson> {
  return apiPatch<RememberedPerson>(`${base(poiId)}/${id}`, body);
}

export function deleteRemembered(poiId: string, id: string): Promise<void> {
  return apiDelete<void>(`${base(poiId)}/${id}`);
}

export function uploadRememberedPhoto(poiId: string, id: string, file: File): Promise<RememberedPerson> {
  const formData = new FormData();
  formData.append('image', file);
  return apiPostForm<RememberedPerson>(`${base(poiId)}/${id}/photo`, formData);
}

export function removeRememberedPhoto(poiId: string, id: string): Promise<RememberedPerson> {
  return apiDelete<RememberedPerson>(`${base(poiId)}/${id}/photo`);
}

export function removeRemembranceMessage(poiId: string, messageId: string): Promise<void> {
  return apiDelete<void>(`${base(poiId)}/messages/${messageId}/as-team`);
}
