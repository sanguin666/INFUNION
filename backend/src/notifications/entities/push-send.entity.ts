import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export enum PushSendStatus {
  // Expo took it; its receipt (did Firebase or Apple deliver it?) comes later.
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
}

/**
 * One notification sent to one phone, and what became of it; or, with no
 * token, a phone that could not even register (the app reports why).
 *
 * Kept in the database rather than in the server's memory (Seb, 1 Dec
 * 2026): every deploy restarted the counts, and with several copies of
 * the API Technical health only saw the one it asked. Thirty days kept.
 */
@Entity('push_sends')
@Index('IDX_push_sends_created', ['createdAt'])
@Index('IDX_push_sends_user', ['userId'])
export class PushSend {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  // The person whose phone it was, if any. A plain id, not a relation: the
  // log outlives a deleted account only until the next sweep anyway.
  @Column('uuid', { name: 'user_id', nullable: true })
  userId!: string | null;

  @Column('uuid', { name: 'poi_id', nullable: true })
  poiId!: string | null;

  @Column('varchar', { length: 200, nullable: true })
  token!: string | null;

  // Expo's ticket id, to ask for the receipt.
  @Column('varchar', { name: 'ticket_id', length: 100, nullable: true })
  ticketId!: string | null;

  @Column({ type: 'enum', enum: PushSendStatus, enumName: 'push_sends_status_enum' })
  status!: PushSendStatus;

  // Expo's code when it failed: InvalidCredentials (the Firebase key is
  // missing on expo.dev), MessageRateExceeded…, or RegistrationFailed.
  @Column('varchar', { length: 60, nullable: true })
  error!: string | null;

  @Column('varchar', { length: 300, nullable: true })
  message!: string | null;
}
