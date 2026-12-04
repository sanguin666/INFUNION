import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { RememberedPerson } from './remembered-person.entity.js';

/** A few words a member leaves for someone in memory. */
@Entity('remembrance_messages')
@Index('IDX_remembrance_messages_person', ['person'])
export class RemembranceMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => RememberedPerson, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'person_id' })
  person!: Relation<RememberedPerson>;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'author_id' })
  author?: Relation<User> | null;

  @Column({ name: 'author_name', type: 'varchar', nullable: true })
  authorName?: string | null;

  @Column('text')
  body!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
