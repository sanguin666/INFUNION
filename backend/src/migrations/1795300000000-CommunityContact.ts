import type { MigrationInterface, QueryRunner } from 'typeorm';

/** The community's phone and website (Seb, 1 Dec 2026), and the home page section that shows them. */
export class CommunityContact1795300000000 implements MigrationInterface {
  name = 'CommunityContact1795300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pois" ADD "phone" character varying(30)`);
    await queryRunner.query(`ALTER TABLE "pois" ADD "website" character varying(200)`);
    await queryRunner.query(`ALTER TYPE "public"."poi_page_blocks_type_enum" ADD VALUE IF NOT EXISTS 'contact'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Postgres can't take a value out of an enum: 'contact' stays, unused.
    await queryRunner.query(`DELETE FROM "poi_page_blocks" WHERE "type" = 'contact'`);
    await queryRunner.query(`ALTER TABLE "pois" DROP COLUMN "website"`);
    await queryRunner.query(`ALTER TABLE "pois" DROP COLUMN "phone"`);
  }
}
