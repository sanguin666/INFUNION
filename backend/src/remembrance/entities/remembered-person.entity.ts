import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { Poi } from '../../pois/entities/poi.entity.js';

/**
 * Someone the community remembers (In memory, Seb 3 Dec 2026): added by
 * the team, shown to members, who can leave a few words.
 */
@Entity('remembered_people')
@Index('IDX_remembered_people_poi', ['poi'])
export class RememberedPerson {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Poi, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'poi_id' })
  poi!: Relation<Poi>;

  @Column()
  name!: string;

  // Plain dates (YYYY-MM-DD): a birthday has no time zone.
  @Column({ name: 'born_on', type: 'date', nullable: true })
  bornOn?: string | null;

  @Column({ name: 'died_on', type: 'date' })
  diedOn!: string;

  @Column({ name: 'photo_url', type: 'varchar', nullable: true })
  photoUrl?: string | null;

  @Column({ type: 'text', nullable: true })
  text?: string | null;

  // Whether members can leave messages; the team can still remove any.
  @Column({ name: 'messages_open', default: true })
  messagesOpen!: boolean;

  // Members are told on the day each year (from the first anniversary).
  @Column({ name: 'anniversary_reminder', default: true })
  anniversaryReminder!: boolean;

  // The last anniversary members were told about, so each is sent once.
  @Column({ name: 'reminded_on', type: 'date', nullable: true })
  remindedOn?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
