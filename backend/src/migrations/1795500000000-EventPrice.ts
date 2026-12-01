import { MigrationInterface, QueryRunner } from 'typeorm';

/** Events can say what they cost (Seb, 1 Dec 2026): 0 is free, null not stated. */
export class EventPrice1795500000000 implements MigrationInterface {
  name = 'EventPrice1795500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "price" numeric(8,2)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "events" DROP COLUMN IF EXISTS "price"`);
  }
}
