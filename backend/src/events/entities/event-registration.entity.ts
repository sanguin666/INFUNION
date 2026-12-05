import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Event } from './event.entity.js';
import { User } from '../../users/entities/user.entity.js';

export type RegistrationStatus = 'going' | 'cancelled';

/**
 * Someone who signed up for an event (Seb, 5 Dec 2026). One row per
 * person and event: cancelling keeps the row, signing up again reuses it.
 * When the place is paid in the app, `donationId` is the payment, and the
 * place only counts once it is paid (or while the payer is on Stripe's
 * page, for a short while: see registration-rules.ts).
 */
@Entity('event_registrations')
@Index('IDX_event_registrations_event', ['event'])
@Index(['event', 'user'], { unique: true })
export class EventRegistration {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'event_id' })
  event!: Relation<Event>;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>;

  // The name as it was when they signed up, for the team's list.
  @Column('varchar', { length: 120, nullable: true })
  name?: string | null;

  @Column('varchar', { length: 10, default: 'going' })
  status!: RegistrationStatus;

  @Column('uuid', { name: 'donation_id', nullable: true })
  donationId?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  // When they signed up last (a new sign-up after cancelling moves it).
  @Column('timestamptz', { name: 'signed_up_at', default: () => 'now()' })
  signedUpAt!: Date;

  @Column('timestamptz', { name: 'cancelled_at', nullable: true })
  cancelledAt?: Date | null;
}
