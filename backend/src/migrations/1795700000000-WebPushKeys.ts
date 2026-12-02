import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The key pair (VAPID) that signs web push notifications to the installed
 * web app (PWA, Seb, 2 Dec 2026). Made by the API itself the first time
 * it is needed and kept here, so nobody has to set it up on Railway; the
 * VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY variables override it.
 */
export class WebPushKeys1795700000000 implements MigrationInterface {
  name = 'WebPushKeys1795700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "web_push_keys" ("id" integer NOT NULL, "public_key" character varying NOT NULL, "private_key" character varying NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_57fefb8ae5ccfa8aa63c99f6391" PRIMARY KEY ("id"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "web_push_keys"`);
  }
}
