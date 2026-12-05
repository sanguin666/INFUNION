import { ApiError, apiDelete, apiGet, apiPatch, apiPost, setSuperadminSession, type SuperadminSession } from './client';
import type { BillingSummary, ModuleType, PlanTier, PoiType, SupportedLanguage } from './types';

// ---- the code step

// codeRequired is false while the server has SUPERADMIN_2FA=off (older servers leave it out).
export type SuperadminStatus = { email: string; enrolled: boolean; codeRequired?: boolean };

export function getSuperadminStatus(): Promise<SuperadminStatus> {
  return apiGet<SuperadminStatus>('/superadmin/auth/status');
}

export function startEnrollment(password: string): Promise<{ secret: string; otpauthUrl: string }> {
  return apiPost('/superadmin/auth/enroll', { password });
}

export function confirmEnrollment(code: string): Promise<SuperadminSession> {
  return apiPost<SuperadminSession>('/superadmin/auth/enroll/confirm', { code });
}

export function openWithoutCode(): Promise<SuperadminSession> {
  return apiPost<SuperadminSession>('/superadmin/auth/open', {});
}

export function verifyCode(code: string): Promise<SuperadminSession> {
  return apiPost<SuperadminSession>('/superadmin/auth/verify', { code });
}

export const SUPERADMIN_EXPIRED_EVENT = 'infunion-superadmin-expired';

/**
 * Every superadmin call: a 401 means the hour is up (or the session was
 * never there), so the tab forgets it and the gate asks for a code again.
 */
async function guarded<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      setSuperadminSession(null);
      window.dispatchEvent(new Event(SUPERADMIN_EXPIRED_EVENT));
    }
    throw error;
  }
}

// ---- what members ask the assistant

export type AssistantQuestions = {
  days: number;
  total: number;
  answered: number;
  communities: number;
  topics: { topic: string; total: number; unanswered: number }[];
  questions: { question: string; topic: string; answered: boolean; language: string; poiId: string; poiName: string; createdAt: string }[];
  communityOptions: { id: string; name: string }[];
};

export const getAssistantQuestions = (days: number, poiId?: string, audience: 'member' | 'admin' = 'member') =>
  guarded(() =>
    apiGet<AssistantQuestions>(
      `/superadmin/assistant-questions?days=${days}&audience=${audience}${poiId ? `&poiId=${encodeURIComponent(poiId)}` : ''}`,
    ),
  );

// ---- overview

/** One line of "To watch": a kind plus its figures, worded by the admin in its own language. */
export type WatchItem = {
  level: 'warn' | 'alert' | 'ok';
  kind: 'trialEnding' | 'requestsWaiting' | 'adminQuiet' | 'suspended' | 'closing' | 'demoLogin' | 'errors' | 'ok';
  poiId?: string;
  poiName?: string;
  module?: string;
  plan?: PlanTier;
  n?: number;
  days?: number;
  date?: string;
  never?: boolean;
};

export type Overview = {
  generatedAt: string;
  environment: string;
  revenue: {
    thisMonth: number;
    lastMonth: number;
    byMonth: { month: string; total: number }[];
    monthlyRecurring: number;
    paidPlans: number;
    trialPlans: number;
    trialPotential: number;
    offeredPlans: number;
    offeredModules: number;
    demo: boolean;
  };
  communities: { total: number; comped: number; paying: number; suspended: number; newThisMonth: number };
  members: { total: number; newThisMonth: number; active30Days: number };
  donations: { thisMonth: number; fee: number; count: number };
  requests: { open: number; waitingOverAWeek: number };
  watch: WatchItem[];
};

export const getOverview = () => guarded(() => apiGet<Overview>('/superadmin/overview'));

// ---- communities

export type CommunityBilling = 'comped' | 'offered' | 'paying' | 'trial' | 'free' | 'suspended' | 'closing' | 'closed';

export type CommunityRow = {
  id: string;
  name: string;
  city: string | null;
  postalCode: string | null;
  language: SupportedLanguage;
  createdAt: string;
  suspendedAt: string | null;
  closesAt: string | null;
  closedAt: string | null;
  awaitingApproval: boolean;
  billing: CommunityBilling;
  members: number;
  admins: number;
  lastAdminLoginAt: string | null;
  liveModules: number;
  totalModules: number;
  plan: PlanTier;
  offeredModules: number;
  nextTrialEnd: string | null;
  monthly: number;
};

export type CommunityAdmin = {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  lastLoginAt: string | null;
  // The other places this person runs (one priest, three churches).
  otherPlaces: { id: string; name: string }[];
};

export type CommunityDetail = {
  poi: {
    id: string;
    name: string;
    type: PoiType;
    language: SupportedLanguage;
    address: string | null;
    city: string | null;
    postalCode: string | null;
    qrCodeToken: string;
    createdAt: string;
    suspendedAt: string | null;
    // A community closing its own account (Settings › Account), or closed.
    closingRequestedAt: string | null;
    closingRequestedBy: string | null;
    closingReason: string | null;
    closesAt: string | null;
    closedAt: string | null;
    // Express sign-up: hidden until approved; first sign-in setup steps done.
    awaitingApproval: boolean;
    setupDoneAt: string | null;
  };
  memberCount: number;
  admins: CommunityAdmin[];
  billing: BillingSummary;
  allModules: ModuleType[];
};

export type CommunityInput = {
  name?: string;
  // The kind of place: only the superadmin sets it (Seb, 18 Oct 2026).
  type?: PoiType;
  language?: SupportedLanguage;
  address?: string;
  city?: string;
  postalCode?: string;
  offeredPlan?: PlanTier;
};

export type NewAdmin = { userId: string; email: string; temporaryPassword: string | null };

export const listCommunities = () => guarded(() => apiGet<CommunityRow[]>('/superadmin/pois'));

export const createCommunity = (body: CommunityInput & { name: string; adminEmail: string; adminFirstName?: string }) =>
  guarded(() => apiPost<{ poi: { id: string; name: string }; admin: NewAdmin }>('/superadmin/pois', body));

export const getCommunity = (poiId: string) => guarded(() => apiGet<CommunityDetail>(`/superadmin/pois/${poiId}`));

export const updateCommunity = (poiId: string, body: CommunityInput) =>
  guarded(() => apiPatch<CommunityDetail>(`/superadmin/pois/${poiId}`, body));

export const setSuspended = (poiId: string, suspended: boolean) =>
  guarded(() => apiPost<CommunityDetail>(`/superadmin/pois/${poiId}/${suspended ? 'suspend' : 'unsuspend'}`));

// Close now: the same erasure as a community's own closing, today.
export const closeCommunity = (poiId: string, confirmName: string) =>
  guarded(() => apiPost<{ closed: true }>(`/superadmin/pois/${poiId}/close`, { confirmName }));

// Takes back a community's own closing request, before its date.
export const keepCommunity = (poiId: string) =>
  guarded(() => apiPost<CommunityDetail>(`/superadmin/pois/${poiId}/keep`));

export type ModuleAction = 'start' | 'stop' | 'offer' | 'unoffer';

export type PlanAction = 'offer' | 'unoffer' | 'extend-trial';

export const planAction = (poiId: string, action: PlanAction, tier?: PlanTier) =>
  guarded(() => apiPost<CommunityDetail>(`/superadmin/pois/${poiId}/plan/${action}`, { tier }));

export const moduleAction = (poiId: string, type: ModuleType, action: ModuleAction) =>
  guarded(() => apiPost<CommunityDetail>(`/superadmin/pois/${poiId}/modules/${type}/${action}`));

export const addAdmin = (poiId: string, email: string, firstName?: string) =>
  guarded(() => apiPost<{ admin: NewAdmin; community: CommunityDetail }>(`/superadmin/pois/${poiId}/admins`, { email, firstName }));

export type AdminLookup =
  | { exists: false }
  | { exists: true; userId: string; firstName: string | null; lastName: string | null; places: { id: string; name: string }[] };

/** Before "Add an admin": is this email already someone, and where are they admin? */
export const lookupAdmin = (email: string) =>
  guarded(() => apiGet<AdminLookup>(`/superadmin/admins/lookup?email=${encodeURIComponent(email)}`));

export const removeAdmin = (poiId: string, userId: string) =>
  guarded(() => apiDelete<CommunityDetail>(`/superadmin/pois/${poiId}/admins/${userId}`));

export const resetAdminPassword = (poiId: string, userId: string) =>
  guarded(() => apiPost<{ email: string; temporaryPassword?: string; linkSent?: boolean }>(`/superadmin/pois/${poiId}/admins/${userId}/reset-password`));

// ---- accounts

export type Account = {
  id: string;
  email: string | null;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  language: SupportedLanguage;
  createdAt: string;
  lastSeenAt: string | null;
  lastLoginAt: string | null;
  isSuperadmin: boolean;
  communities: { id: string; name: string; role: 'member' | 'admin'; joinedAt: string }[];
  // The phones notifications can reach, and what became of the last ones.
  phones?: { language: string; registeredAt: string; lastOpenedAt: string }[];
  recentPushes?: { at: string; status: 'pending' | 'delivered' | 'failed'; error: string | null }[];
};

export const searchAccounts = (q: string) =>
  guarded(() => apiGet<Account[]>(`/superadmin/users?q=${encodeURIComponent(q)}`));

export const addPlaceToAccount = (userId: string, poiId: string) =>
  guarded(() => apiPost<{ admin: NewAdmin; account: Account }>(`/superadmin/users/${userId}/places/${poiId}`));

export const removePlaceFromAccount = (userId: string, poiId: string) =>
  guarded(() => apiDelete<Account>(`/superadmin/users/${userId}/places/${poiId}`));

export const deleteAccount = (userId: string) => guarded(() => apiDelete<{ deleted: true }>(`/superadmin/users/${userId}`));

// ---- health and journal

export type Health = {
  environment: string;
  nodeEnv: string;
  version: string | null;
  branch: string | null;
  startedAt: string;
  uptimeSeconds: number;
  memoryMb: number;
  database: { ok: boolean; latencyMs: number; sizeMb: number };
  errors24h: number;
  recentErrors: { at: string; method: string; path: string; status: number; message: string }[];
  push: {
    enabled: boolean;
    devices: number;
    // Over the last `days`, kept in the database: sent to Expo, then
    // delivered or not per the receipts Expo gets back from Firebase and
    // Apple. Problems also list phones that could not register.
    days?: number;
    lastSentAt?: string | null;
    sent?: number;
    delivered?: number;
    pending?: number;
    failed?: number;
    problems?: { at: string; error: string; message: string }[];
  };
  demoLogin: boolean;
  stripe: boolean;
  warnings: ('demoLogin' | 'initialPassword' | 'reset2fa' | 'cors' | 'twoFactorOff')[];
};

export const getHealth = () => guarded(() => apiGet<Health>('/superadmin/health'));

export type JournalEntry = {
  id: string;
  createdAt: string;
  action: string;
  actorId: string | null;
  actorEmail: string | null;
  poiId: string | null;
  poiName: string | null;
  details: Record<string, unknown>;
  ip: string | null;
};

export const getJournal = (params: { before?: string; action?: string } = {}) => {
  const query = new URLSearchParams();
  if (params.before) query.set('before', params.before);
  if (params.action) query.set('action', params.action);
  const suffix = query.toString() ? `?${query}` : '';
  return guarded(() => apiGet<JournalEntry[]>(`/superadmin/audit${suffix}`));
};

export const changeSuperadminPassword = (currentPassword: string, newPassword: string) =>
  guarded(() => apiPost<{ changed: true }>('/superadmin/me/password', { currentPassword, newPassword }));

// ---- place requests from the landing (Seb, 30 Oct 2026)

export type RegistrationStatus = 'started' | 'pending' | 'question' | 'approved' | 'declined' | 'withdrawn';

export type RegistrationRow = {
  id: string;
  status: RegistrationStatus;
  placeName: string;
  type: PoiType;
  city: string;
  plan: PlanTier;
  firstName: string;
  lastName: string;
  email: string;
  claim: boolean;
  poiId: string | null;
  createdAt: string;
  warnings: number;
  // Express sign-up (Seb, 5 Dec 2026): the community exists since the
  // sign-up; its documents come later, with reminders meanwhile.
  express: boolean;
  documentsSentAt: string | null;
  remindersSent: number;
};

export type RegistrationCheck = {
  key:
    | 'emailConfirmed'
    | 'taxIdValid'
    | 'taxIdKind'
    | 'taxIdUnused'
    | 'trialUnused'
    | 'nameUnused'
    | 'website'
    | 'firstFromEmail'
    | 'firstFromIp'
    | 'firstFromPhone'
    | 'documentChecked'
    | 'account';
  level: 'ok' | 'warn' | 'info';
  detail?: string;
  n?: number;
};

export type RegistrationDetail = Omit<RegistrationRow, 'warnings'> & {
  address: string;
  postalCode: string;
  country: string;
  language: SupportedLanguage;
  website: string | null;
  legalName: string;
  taxId: string;
  documentName: string | null;
  // Relative signed link; the API base goes in front.
  documentUrl: string | null;
  documentCheckedAt: string | null;
  existingPoi: { id: string; name: string; city: string | null } | null;
  role: string;
  phone: string | null;
  billingInterval: 'monthly' | 'yearly';
  termsVersion: string;
  dpaVersion: string;
  religiousDataAgreed: boolean;
  signedName: string;
  signedAt: string;
  ip: string | null;
  question: string | null;
  questionedAt: string | null;
  declineReason: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  withdrawnAt: string | null;
  withdrawReason: string | null;
  checks: RegistrationCheck[];
};

export type RegistrationFilter = 'open' | 'started' | 'approved' | 'declined' | 'withdrawn' | 'all';

export const listRegistrations = (status: RegistrationFilter) =>
  guarded(() => apiGet<RegistrationRow[]>(`/superadmin/registrations?status=${status}`));

export const countOpenRegistrations = () => guarded(() => apiGet<{ open: number; started: number }>('/superadmin/registrations/count'));

// "Run setup again": its admin opens on the first sign-in setup steps.
export const runSetupAgain = (poiId: string) => guarded(() => apiPost<unknown>(`/superadmin/pois/${poiId}/setup-again`));

export const getRegistration = (id: string) => guarded(() => apiGet<RegistrationDetail>(`/superadmin/registrations/${id}`));

export const setRegistrationDocumentChecked = (id: string, checked: boolean) =>
  guarded(() => apiPost<RegistrationDetail>(`/superadmin/registrations/${id}/document/${checked ? 'checked' : 'unchecked'}`));

export const approveRegistration = (id: string, body: { type?: PoiType; offerPlan?: boolean }) =>
  guarded(() =>
    apiPost<{ registration: RegistrationDetail; admin: NewAdmin; emailsDelivered: boolean }>(
      `/superadmin/registrations/${id}/approve`,
      body,
    ),
  );

export const questionRegistration = (id: string, message: string) =>
  guarded(() => apiPost<RegistrationDetail>(`/superadmin/registrations/${id}/question`, { message }));

export const declineRegistration = (id: string, reason: string, block: boolean) =>
  guarded(() => apiPost<RegistrationDetail>(`/superadmin/registrations/${id}/decline`, { reason, block }));
