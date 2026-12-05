import { apiGet, apiPost } from './client';
import type { CheckoutResult } from './donations';

/** Private communities and paid membership (Seb, 5 Dec 2026). */
export type MembershipState = 'ok' | 'must_pay' | 'paying' | 'lapsed' | 'not_member';

export type MyMembership = {
  state: MembershipState;
  fee: number | null;
  period: 'once' | 'month' | null;
  access: 'free' | 'offered' | 'fee' | null;
  paidThrough: string | null;
  donationId: string | null;
  recurring: boolean;
  stopped: boolean;
  paymentProblem: string | null;
};

export function getMyMembership(poiId: string): Promise<MyMembership> {
  return apiGet<MyMembership>(`/pois/${encodeURIComponent(poiId)}/membership`);
}

export function payMembership(poiId: string): Promise<CheckoutResult> {
  return apiPost<CheckoutResult>(`/pois/${encodeURIComponent(poiId)}/membership/pay`);
}

export function stopMembership(poiId: string): Promise<MyMembership> {
  return apiPost<MyMembership>(`/pois/${encodeURIComponent(poiId)}/membership/stop`);
}

export function membershipCardUrl(poiId: string): Promise<{ url: string }> {
  return apiPost<{ url: string }>(`/pois/${encodeURIComponent(poiId)}/membership/card`);
}

/** Whether only members read this community. */
export function membersOnly(poi: { inviteOnly?: boolean; membershipFee?: number | null; membershipPeriod?: string | null }): boolean {
  return !!poi.inviteOnly || ((poi.membershipFee ?? 0) > 0 && !!poi.membershipPeriod);
}
