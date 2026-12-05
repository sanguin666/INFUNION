import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { Poi } from '../../pois/entities/poi.entity.js';

/** One news post or event posted on Facebook or Instagram, or the error that stopped it. */
@Entity('social_posts')
@Index('IDX_social_posts_item', ['poi', 'itemId'])
export class SocialPost {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Poi, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'poi_id' })
  poi!: Relation<Poi>;

  /** 'news' or 'events'. */
  @Column({ type: 'varchar' })
  kind!: string;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId!: string;

  /** 'facebook' or 'instagram'. */
  @Column({ type: 'varchar' })
  network!: string;

  @Column({ type: 'varchar' })
  status!: 'posted' | 'failed';

  @Column({ name: 'external_id', type: 'varchar', nullable: true })
  externalId?: string | null;

  @Column({ type: 'varchar', nullable: true })
  url?: string | null;

  @Column({ type: 'text', nullable: true })
  error?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
