import { apiGet, apiPatch, apiPost, apiPut } from './client';

/** Who can join and what it costs (Seb, 5 Dec 2026). */
export type MembershipSettings = {
  inviteOnly: boolean;
  inviteCode: string | null;
  inviteLink: string | null;
  membershipFee: number | null;
  membershipPeriod: 'once' | 'month' | null;
  paymentsReady: boolean;
};

export type MembershipState = 'ok' | 'must_pay' | 'paying' | 'lapsed';

/** One member's fee situation, for the Members list. */
export type MemberFeeLine = {
  userId: string;
  access: 'free' | 'offered' | 'fee';
  state: MembershipState;
  recurring: boolean;
  paymentProblem: string | null;
};

export type MembershipSettingsInput = {
  inviteOnly?: boolean;
  membershipFee?: number | null;
  membershipPeriod?: 'once' | 'month' | null;
  keepExistingFree?: boolean;
};

export function getMembershipSettings(poiId: string): Promise<MembershipSettings> {
  return apiGet<MembershipSettings>(`/pois/${poiId}/membership-settings`);
}

export function updateMembershipSettings(poiId: string, body: MembershipSettingsInput): Promise<MembershipSettings> {
  return apiPut<MembershipSettings>(`/pois/${poiId}/membership-settings`, body);
}

export function newInviteCode(poiId: string): Promise<MembershipSettings> {
  return apiPost<MembershipSettings>(`/pois/${poiId}/membership-settings/new-code`);
}

export function getMemberFees(poiId: string): Promise<MemberFeeLine[]> {
  return apiGet<MemberFeeLine[]>(`/pois/${poiId}/membership-settings/members`);
}

export function setMemberOffered(poiId: string, userId: string, offered: boolean): Promise<MemberFeeLine> {
  return apiPatch<MemberFeeLine>(`/pois/${poiId}/membership-settings/members/${userId}`, { offered });
}
