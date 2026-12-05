import { DonationStatus } from '../donations/entities/donation.entity.js';
import { MemberRole } from '../common/enums/member-role.enum.js';
import type { MemberAccess } from '../user-pois/entities/user-poi.entity.js';
import type { MembershipPeriod } from '../pois/entities/poi.entity.js';

/**
 * Paid membership (Seb, 5 Dec 2026): who is up to date with the fee.
 *
 * A monthly fee runs a month from each payment, plus a grace period for
 * a card that failed or ran out: past that, the member loses access to
 * the community until they pay again. A fee paid once lasts for good.
 */
export const GRACE_DAYS = 14;

/** How long someone on Stripe's page paying the fee is waited for. */
export const PAYING_MINUTES = 30;

export type MembershipState =
  // Nothing to pay, or paid up.
  | 'ok'
  // Joined, the fee isn't paid yet.
  | 'must_pay'
  // On Stripe's page right now.
  | 'paying'
  // Was paying every month, and stopped (or the card failed) long enough ago.
  | 'lapsed'
  // Not a member (yet): for "my membership" only.
  | 'not_member';

export type FeeSettings = { membershipFee?: number | null; membershipPeriod?: MembershipPeriod | null };

export function feeApplies(poi: FeeSettings): boolean {
  return (poi.membershipFee ?? 0) > 0 && (poi.membershipPeriod === 'once' || poi.membershipPeriod === 'month');
}

export type FeePayment = {
  status: DonationStatus;
  recurring: boolean;
  createdAt: Date;
};

function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

/** Until when a monthly member has access: a month after their last payment, plus the grace. */
/** The day the last monthly payment covers up to (what members are shown). */
export function paidThrough(lastPaidAt: Date): Date {
  return addMonths(lastPaidAt, 1);
}

/** When access stops if the next payment never arrives: paid-through day plus the grace days. */
export function accessUntil(lastPaidAt: Date): Date {
  return new Date(paidThrough(lastPaidAt).getTime() + GRACE_DAYS * 86_400_000);
}

export function membershipState(
  poi: FeeSettings,
  membership: { role: MemberRole; access: MemberAccess },
  first: FeePayment | null,
  lastPaidAt: Date | null,
  now = new Date(),
): MembershipState {
  if (membership.role === MemberRole.ADMIN) return 'ok';
  if (!feeApplies(poi)) return 'ok';
  if (membership.access !== 'fee') return 'ok';
  if (!first) return 'must_pay';
  if (first.status === DonationStatus.PENDING) {
    return now.getTime() - first.createdAt.getTime() < PAYING_MINUTES * 60_000 ? 'paying' : 'must_pay';
  }
  if (first.status !== DonationStatus.COMPLETED) return 'must_pay';
  if (!first.recurring) return 'ok';
  const last = lastPaidAt ?? first.createdAt;
  return now.getTime() < accessUntil(last).getTime() ? 'ok' : 'lapsed';
}

/** Whether this kind of community keeps its content for members only. */
export function membersOnly(poi: FeeSettings & { inviteOnly?: boolean }): boolean {
  return !!poi.inviteOnly || feeApplies(poi);
}
