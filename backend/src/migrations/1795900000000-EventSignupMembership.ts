import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Event sign-up with payment in the app, private communities and paid
 * membership (Seb, 5 Dec 2026).
 */
export class EventSignupMembership1795900000000 implements MigrationInterface {
  name = 'EventSignupMembership1795900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."donations_purpose_enum" ADD VALUE IF NOT EXISTS 'event'`);
    await queryRunner.query(`ALTER TYPE "public"."donations_purpose_enum" ADD VALUE IF NOT EXISTS 'membership'`);

    await queryRunner.query(`ALTER TABLE "events" ADD "signup_open" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "events" ADD "capacity" integer`);
    await queryRunner.query(`ALTER TABLE "events" ADD "pay_in_app" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "events" ADD "signup_closes_at" TIMESTAMP WITH TIME ZONE`);

    await queryRunner.query(`
      CREATE TABLE "event_registrations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" character varying(120),
        "status" character varying(10) NOT NULL DEFAULT 'going',
        "donation_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "signed_up_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "cancelled_at" TIMESTAMP WITH TIME ZONE,
        "event_id" uuid,
        "user_id" uuid,
        CONSTRAINT "PK_event_registrations" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_event_registrations_event" ON "event_registrations" ("event_id")`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_73e2fef1cef19c806dcd5a8c4f" ON "event_registrations" ("event_id", "user_id")`,
    );
    await queryRunner.query(`
      ALTER TABLE "event_registrations" ADD CONSTRAINT "FK_28b0a253c87a80a4b013c437f7d"
      FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "event_registrations" ADD CONSTRAINT "FK_e42ba7c85b05c49c8de4f360543"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    await queryRunner.query(`ALTER TABLE "pois" ADD "invite_only" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "pois" ADD "invite_code" character varying(12)`);
    await queryRunner.query(`ALTER TABLE "pois" ADD CONSTRAINT "UQ_pois_invite_code" UNIQUE ("invite_code")`);
    await queryRunner.query(`ALTER TABLE "pois" ADD "membership_fee" numeric(8,2)`);
    await queryRunner.query(`ALTER TABLE "pois" ADD "membership_period" character varying(10)`);

    await queryRunner.query(`ALTER TABLE "user_pois" ADD "access" character varying(10) NOT NULL DEFAULT 'free'`);
    await queryRunner.query(`ALTER TABLE "user_pois" ADD "membership_donation_id" uuid`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user_pois" DROP COLUMN "membership_donation_id"`);
    await queryRunner.query(`ALTER TABLE "user_pois" DROP COLUMN "access"`);
    await queryRunner.query(`ALTER TABLE "pois" DROP COLUMN "membership_period"`);
    await queryRunner.query(`ALTER TABLE "pois" DROP COLUMN "membership_fee"`);
    await queryRunner.query(`ALTER TABLE "pois" DROP CONSTRAINT "UQ_pois_invite_code"`);
    await queryRunner.query(`ALTER TABLE "pois" DROP COLUMN "invite_code"`);
    await queryRunner.query(`ALTER TABLE "pois" DROP COLUMN "invite_only"`);
    await queryRunner.query(`DROP TABLE "event_registrations"`);
    await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "signup_closes_at"`);
    await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "pay_in_app"`);
    await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "capacity"`);
    await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "signup_open"`);
    // Postgres can't drop a value from an enum: 'event' and 'membership' stay.
  }
}
