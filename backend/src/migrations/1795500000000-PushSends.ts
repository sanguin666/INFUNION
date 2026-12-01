import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Push notifications and their delivery receipts kept in the database (Seb, 1 Dec 2026). */
export class PushSends1795500000000 implements MigrationInterface {
  name = 'PushSends1795500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."push_sends_status_enum" AS ENUM('pending', 'delivered', 'failed')`);
    await queryRunner.query(
      `CREATE TABLE "push_sends" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "user_id" uuid, "poi_id" uuid, "token" character varying(200), "ticket_id" character varying(100), "status" "public"."push_sends_status_enum" NOT NULL, "error" character varying(60), "message" character varying(300), CONSTRAINT "PK_de2e34ff9bb461e516ab1e2240d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_push_sends_created" ON "push_sends" ("created_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_push_sends_user" ON "push_sends" ("user_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "push_sends"`);
    await queryRunner.query(`DROP TYPE "public"."push_sends_status_enum"`);
  }
}
