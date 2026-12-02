import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * The VAPID key pair that signs web push to the installed web app (PWA,
 * 2 Dec 2026). One row, id 1, made by the API the first time it is needed
 * (see WebPushClient); VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY override it.
 */
@Entity('web_push_keys')
export class WebPushKey {
  @PrimaryColumn('integer')
  id!: number;

  @Column('varchar', { name: 'public_key' })
  publicKey!: string;

  @Column('varchar', { name: 'private_key' })
  privateKey!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
