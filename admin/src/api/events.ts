import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import type { Attendee, Event, EventCategory, EventException, EventRecurrence } from './types';

// null clears endsAt / repeatUntil on an update.
export type EventInput = {
  title: string;
  startsAt: string;
  endsAt?: string | null;
  location?: string;
  description?: string;
  // In euros: 0 is free, null not stated.
  price?: number | null;
  category?: EventCategory;
  recurrence?: EventRecurrence;
  repeatUntil?: string | null;
  repeatDays?: number[];
  monthlyWeek?: number | null;
  monthlyWeekday?: number | null;
  monthlyDay?: number | null;
  exceptions?: EventException[];
  signupOpen?: boolean;
  capacity?: number | null;
  payInApp?: boolean;
  signupClosesAt?: string | null;
};

/** Who signed up for an event (the team's "Who's coming"). */
export function getAttendees(poiId: string, eventId: string): Promise<Attendee[]> {
  return apiGet<Attendee[]>(`/pois/${poiId}/events/${eventId}/attendees`);
}

export function getEvents(poiId: string): Promise<Event[]> {
  return apiGet<Event[]>(`/pois/${poiId}/events`);
}

export function createEvent(poiId: string, body: EventInput): Promise<Event> {
  return apiPost<Event>(`/pois/${poiId}/events`, body);
}

export function updateEvent(poiId: string, id: string, body: Partial<EventInput>): Promise<Event> {
  return apiPatch<Event>(`/pois/${poiId}/events/${id}`, body);
}

export function deleteEvent(poiId: string, id: string): Promise<void> {
  return apiDelete<void>(`/pois/${poiId}/events/${id}`);
}
