import { DonationStatus } from '../donations/entities/donation.entity.js';
import { EventRecurrence } from './entities/event-kinds.js';
import type { Event } from './entities/event.entity.js';

/**
 * How long a place is held for someone who is on Stripe's page paying
 * for it. Past that, an unfinished payment no longer takes a place.
 */
export const PAYING_HOLD_MINUTES = 30;

/** Where one sign-up stands, as the app and the team's list show it. */
export type PlaceState = 'going' | 'paying' | 'cancelled' | 'unpaid';

export function placeState(
  registration: { status: string; donationId?: string | null; signedUpAt: Date },
  payment: { status: DonationStatus } | null | undefined,
  now = new Date(),
): PlaceState {
  if (registration.status === 'cancelled') return 'cancelled';
  if (!registration.donationId) return 'going';
  if (payment?.status === DonationStatus.COMPLETED) return 'going';
  if (payment?.status === DonationStatus.PENDING) {
    const held = now.getTime() - registration.signedUpAt.getTime() < PAYING_HOLD_MINUTES * 60_000;
    return held ? 'paying' : 'unpaid';
  }
  return 'unpaid';
}

/** Whether a place counts against the event's limit. */
export function takesAPlace(state: PlaceState): boolean {
  return state === 'going' || state === 'paying';
}

/** Whether the price is paid in the app when signing up. */
export function paidInApp(event: Pick<Event, 'payInApp' | 'price'>): boolean {
  return event.payInApp && (event.price ?? 0) > 0;
}

/**
 * Why new sign-ups are refused, or null when they're open. Only one-off
 * events take sign-ups, and only until they start (or the closing date).
 */
export function signupClosedReason(
  event: Pick<Event, 'signupOpen' | 'recurrence' | 'startsAt' | 'signupClosesAt'>,
  now = new Date(),
): 'not_open' | 'closed' | null {
  if (!event.signupOpen || event.recurrence !== EventRecurrence.NONE) return 'not_open';
  if (event.startsAt.getTime() <= now.getTime()) return 'closed';
  if (event.signupClosesAt && event.signupClosesAt.getTime() <= now.getTime()) return 'closed';
  return null;
}
