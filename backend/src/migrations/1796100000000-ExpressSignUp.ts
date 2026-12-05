import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Express sign-up and the first sign-in setup steps (Seb, 5 Dec 2026): a
 * community from the landing opens at once, hidden until approved; its
 * documents come later; the team is reminded if they don't.
 */
export class ExpressSignUp1796100000000 implements MigrationInterface {
  name = 'ExpressSignUp1796100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pois" ADD "awaiting_approval" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "pois" ADD "setup_done_at" TIMESTAMP WITH TIME ZONE`);
    // Every community that exists already is past its setup.
    await queryRunner.query(`UPDATE "pois" SET "setup_done_at" = now()`);
    await queryRunner.query(`ALTER TABLE "place_registrations" ADD "reminders_sent" integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE "place_registrations" ADD "documents_sent_at" TIMESTAMP WITH TIME ZONE`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "place_registrations" DROP COLUMN "documents_sent_at"`);
    await queryRunner.query(`ALTER TABLE "place_registrations" DROP COLUMN "reminders_sent"`);
    await queryRunner.query(`ALTER TABLE "pois" DROP COLUMN "setup_done_at"`);
    await queryRunner.query(`ALTER TABLE "pois" DROP COLUMN "awaiting_approval"`);
  }
}
