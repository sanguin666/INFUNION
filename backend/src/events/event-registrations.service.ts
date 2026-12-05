import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Event } from './entities/event.entity.js';
import { EventRegistration } from './entities/event-registration.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Donation, DonationPurpose } from '../donations/entities/donation.entity.js';
import { DonationsService, type CheckoutResult } from '../donations/donations.service.js';
import { paidInApp, placeState, signupClosedReason, takesAPlace, type PlaceState } from './registration-rules.js';

/** What the app shows on an event about signing up. */
export type SignupInfo = {
  open: boolean;
  // Why it isn't open any more ('closed'), when sign-ups were on.
  closed: boolean;
  capacity: number | null;
  taken: number;
  placesLeft: number | null;
  payInApp: boolean;
  closesAt: Date | null;
};

/** One line of the team's "Who's coming" list. */
export type AttendeeLine = {
  id: string;
  /** The member, so the team can write to them. */
  userId: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  state: PlaceState;
  paid: number | null;
  signedUpAt: Date;
};

export type MySignup = { state: PlaceState | 'none'; donationId: string | null };

function fullName(user: Pick<User, 'firstName' | 'lastName'> | null | undefined): string | null {
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  return name || null;
}

/**
 * Signing up for an event, and paying for the place in the app when the
 * team asks for it (Seb, 5 Dec 2026). The payment goes through the same
 * flow as a contribution (DonationsService), to the community's own
 * Stripe account, as a gift row with the purpose 'event'.
 */
@Injectable()
export class EventRegistrationsService {
  constructor(
    @InjectRepository(Event)
    private readonly events: Repository<Event>,
    @InjectRepository(EventRegistration)
    private readonly registrations: Repository<EventRegistration>,
    @InjectRepository(Donation)
    private readonly donations: Repository<Donation>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly donationsService: DonationsService,
  ) {}

  /** Sign-up details for each of these events, keyed by event id. */
  async infoFor(events: Event[], now = new Date()): Promise<Map<string, SignupInfo>> {
    const withSignup = events.filter((event) => event.signupOpen);
    const info = new Map<string, SignupInfo>();
    if (withSignup.length === 0) return info;
    const rows = await this.registrations.find({
      where: { event: { id: In(withSignup.map((e) => e.id)) }, status: 'going' },
      relations: { event: true },
    });
    const payments = await this.paymentsOf(rows);
    const taken = new Map<string, number>();
    for (const row of rows) {
      if (takesAPlace(placeState(row, payments.get(row.donationId ?? ''), now))) {
        taken.set(row.event.id, (taken.get(row.event.id) ?? 0) + 1);
      }
    }
    for (const event of withSignup) {
      const count = taken.get(event.id) ?? 0;
      const reason = signupClosedReason(event, now);
      info.set(event.id, {
        open: reason === null,
        closed: reason === 'closed',
        capacity: event.capacity ?? null,
        taken: count,
        placesLeft: event.capacity == null ? null : Math.max(0, event.capacity - count),
        payInApp: paidInApp(event),
        closesAt: event.signupClosesAt ?? null,
      });
    }
    return info;
  }

  async mine(poiId: string, eventId: string, userId: string): Promise<MySignup> {
    await this.findEvent(poiId, eventId);
    const row = await this.registrations.findOne({ where: { event: { id: eventId }, user: { id: userId } } });
    if (!row) return { state: 'none', donationId: null };
    let payment: Donation | null = null;
    if (row.donationId) {
      payment = await this.donations.findOne({ where: { id: row.donationId } });
      // Ask Stripe again while it's still on its way (no webhook locally).
      if (payment) await this.donationsService.refreshFromStripe(payment);
    }
    return { state: placeState(row, payment), donationId: row.donationId ?? null };
  }

  async signUp(
    poiId: string,
    eventId: string,
    userId: string,
    returnUrlBase: string,
  ): Promise<{ state: PlaceState; checkout: CheckoutResult | null }> {
    const event = await this.findEvent(poiId, eventId);
    const reason = signupClosedReason(event);
    if (reason) throw new ConflictException(reason === 'closed' ? 'signup_closed' : 'signup_not_open');

    let row = await this.registrations.findOne({ where: { event: { id: eventId }, user: { id: userId } } });
    if (row) {
      const current = await this.mine(poiId, eventId, userId);
      if (current.state === 'going') return { state: 'going', checkout: null };
    }

    const info = (await this.infoFor([event])).get(event.id);
    if (info?.placesLeft === 0) throw new ConflictException('event_full');

    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const name = fullName(user);

    let checkout: CheckoutResult | null = null;
    if (paidInApp(event)) {
      checkout = await this.donationsService.startCheckout(
        poiId,
        { amount: event.price as number, donorName: name ?? undefined },
        returnUrlBase,
        {
          donorUserId: userId,
          purpose: DonationPurpose.EVENT,
          productName: `${event.title} — ${event.poi.name}`,
        },
      );
    }

    row ??= this.registrations.create({ event, user });
    Object.assign(row, {
      name,
      status: 'going',
      donationId: checkout?.donationId ?? null,
      signedUpAt: new Date(),
      cancelledAt: null,
    });
    await this.registrations.save(row);
    return { state: checkout?.mode === 'stripe' ? 'paying' : 'going', checkout };
  }

  async cancel(poiId: string, eventId: string, userId: string): Promise<void> {
    await this.findEvent(poiId, eventId);
    const row = await this.registrations.findOne({ where: { event: { id: eventId }, user: { id: userId } } });
    if (!row || row.status === 'cancelled') return;
    row.status = 'cancelled';
    row.cancelledAt = new Date();
    await this.registrations.save(row);
  }

  /** The team's list: everyone who signed up, newest last. */
  async attendees(poiId: string, eventId: string): Promise<AttendeeLine[]> {
    await this.findEvent(poiId, eventId);
    const rows = await this.registrations.find({
      where: { event: { id: eventId } },
      relations: { user: true },
      order: { signedUpAt: 'ASC' },
    });
    const payments = await this.paymentsOf(rows);
    return rows
      .map((row) => {
        const payment = payments.get(row.donationId ?? '') ?? null;
        const state = placeState(row, payment);
        return {
          id: row.id,
          userId: row.user?.id ?? null,
          name: row.name ?? fullName(row.user),
          email: row.user?.email ?? null,
          phone: row.user?.phone ?? null,
          state,
          paid: state === 'going' && payment ? payment.amount : null,
          signedUpAt: row.signedUpAt,
        };
      })
      // An abandoned payment never took a place: nothing to show the team.
      .filter((line) => line.state !== 'unpaid');
  }

  async attendeesCsv(poiId: string, eventId: string): Promise<string> {
    const lines = await this.attendees(poiId, eventId);
    const cell = (value: unknown) => {
      const text = value == null ? '' : String(value);
      return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const header = ['Name', 'Email', 'Phone', 'Status', 'Paid', 'Signed up'];
    const body = lines.map((line) =>
      [line.name, line.email, line.phone, line.state, line.paid ?? '', line.signedUpAt.toISOString()].map(cell).join(','),
    );
    return [header.join(','), ...body].join('\n') + '\n';
  }

  private async paymentsOf(rows: EventRegistration[]): Promise<Map<string, Donation>> {
    const ids = rows.map((row) => row.donationId).filter((id): id is string => !!id);
    if (ids.length === 0) return new Map();
    const found = await this.donations.find({ where: { id: In(ids) } });
    return new Map(found.map((donation) => [donation.id, donation]));
  }

  private async findEvent(poiId: string, eventId: string): Promise<Event> {
    const event = await this.events.findOne({ where: { id: eventId, poi: { id: poiId } }, relations: { poi: true } });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }
}
