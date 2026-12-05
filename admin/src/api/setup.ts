import { apiGet, apiPatch, apiPostForm } from './client';
import type { Poi } from './types';

// Express sign-up (Seb, 5 Dec 2026): where the check before going live stands.
export type VerificationStatus = 'live' | 'not_sent' | 'checking' | 'question' | 'declined';

export type Verification = {
  status: VerificationStatus;
  question: string | null;
  declineReason: string | null;
  legalName: string;
  taxId: string;
  country: string;
  documentName: string | null;
  documentsSentAt: string | null;
};

export function getVerification(poiId: string): Promise<Verification> {
  return apiGet<Verification>(`/pois/${poiId}/verification`);
}

/** "Go live": the legal name, tax ID and document infunion checks. */
export function sendVerification(
  poiId: string,
  body: { legalName: string; taxId: string; lastName?: string; document: File | null },
): Promise<Verification> {
  const form = new FormData();
  form.append('legalName', body.legalName);
  form.append('taxId', body.taxId);
  if (body.lastName) form.append('lastName', body.lastName);
  if (body.document) form.append('document', body.document);
  return apiPostForm<Verification>(`/pois/${poiId}/verification`, form);
}

/** The first sign-in setup steps: done (or skipped), or to show again. */
export function setSetupDone(poiId: string, done: boolean): Promise<Poi> {
  return apiPatch<Poi>(`/pois/${poiId}/setup`, { done });
}
