import { MigrationInterface, QueryRunner } from 'typeorm';

/** Events can be a meditation (Seb, 1 Dec 2026): a Buddhist centre's classes. */
export class MeditationCategory1795400000000 implements MigrationInterface {
  name = 'MeditationCategory1795400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."events_category_enum" ADD VALUE IF NOT EXISTS 'meditation'`);
  }

  public async down(): Promise<void> {
    // Postgres cannot drop a value from an enum; an unused one is harmless.
  }
}
