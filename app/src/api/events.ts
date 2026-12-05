import { apiDelete, apiGet, apiPost } from './client';
import type { CheckoutResult } from './donations';
import type { Event } from './types';

// Events (Mass times, baptisms, weddings, etc.) are posted by parish staff
// from the admin dashboard — the app only ever reads them.
export function getEvents(poiId: string): Promise<Event[]> {
  return apiGet<Event[]>(`/pois/${encodeURIComponent(poiId)}/events`);
}

/** Where the signed-in member stands on an event's sign-up (Seb, 5 Dec 2026). */
export type MySignupState = 'none' | 'going' | 'paying' | 'cancelled' | 'unpaid';

export function getMySignup(poiId: string, eventId: string): Promise<{ state: MySignupState; donationId: string | null }> {
  return apiGet(`/pois/${encodeURIComponent(poiId)}/events/${encodeURIComponent(eventId)}/signup/mine`);
}

export function signUpForEvent(
  poiId: string,
  eventId: string,
): Promise<{ state: MySignupState; checkout: CheckoutResult | null }> {
  return apiPost(`/pois/${encodeURIComponent(poiId)}/events/${encodeURIComponent(eventId)}/signup`);
}

export function cancelMySignup(poiId: string, eventId: string): Promise<void> {
  return apiDelete(`/pois/${encodeURIComponent(poiId)}/events/${encodeURIComponent(eventId)}/signup/mine`);
}
