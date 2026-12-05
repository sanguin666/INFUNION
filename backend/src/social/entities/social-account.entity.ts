import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { Poi } from '../../pois/entities/poi.entity.js';

/** A Facebook Page the community picked while connecting, before it chose one. */
export type PendingPage = { id: string; name: string; instagramId: string | null; instagramUsername: string | null };

/**
 * A community's Facebook Page, and the Instagram account linked to it
 * (Seb, 5 Dec 2026), so the team can also post its news and events there.
 * Tokens are stored encrypted (see token-crypto.ts).
 */
@Entity('social_accounts')
@Index('IDX_social_accounts_poi', ['poi'], { unique: true })
export class SocialAccount {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Poi, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'poi_id' })
  poi!: Relation<Poi>;

  @Column({ name: 'page_id', type: 'varchar', nullable: true })
  pageId?: string | null;

  @Column({ name: 'page_name', type: 'varchar', nullable: true })
  pageName?: string | null;

  @Column({ name: 'page_token', type: 'text', nullable: true })
  pageToken?: string | null;

  @Column({ name: 'instagram_id', type: 'varchar', nullable: true })
  instagramId?: string | null;

  @Column({ name: 'instagram_username', type: 'varchar', nullable: true })
  instagramUsername?: string | null;

  // Between Facebook's sign-in and the team's choice of Page.
  @Column({ name: 'pending_user_token', type: 'text', nullable: true })
  pendingUserToken?: string | null;

  @Column({ name: 'pending_pages', type: 'jsonb', nullable: true })
  pendingPages?: PendingPage[] | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
