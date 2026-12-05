import { MigrationInterface, QueryRunner } from "typeorm";

export class SocialPublishing1795900000000 implements MigrationInterface {
    name = 'SocialPublishing1795900000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "social_accounts" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "page_id" character varying,
                "page_name" character varying,
                "page_token" text,
                "instagram_id" character varying,
                "instagram_username" character varying,
                "pending_user_token" text,
                "pending_pages" jsonb,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                "poi_id" uuid,
                CONSTRAINT "PK_e9e58d2d8e9fafa20af914d9750" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_social_accounts_poi" ON "social_accounts" ("poi_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "social_posts" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "kind" character varying NOT NULL,
                "item_id" uuid NOT NULL,
                "network" character varying NOT NULL,
                "status" character varying NOT NULL,
                "external_id" character varying,
                "url" character varying,
                "error" text,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "poi_id" uuid,
                CONSTRAINT "PK_2161864ea79f14525b8804bd7ff" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_social_posts_item" ON "social_posts" ("poi_id", "item_id")
        `);
        await queryRunner.query(`
            ALTER TABLE "social_accounts"
            ADD CONSTRAINT "FK_9d7750db228fba145bc885dc55e" FOREIGN KEY ("poi_id") REFERENCES "pois"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "social_posts"
            ADD CONSTRAINT "FK_7382462d293f9ceab5fac5c95e4" FOREIGN KEY ("poi_id") REFERENCES "pois"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "social_posts" DROP CONSTRAINT "FK_7382462d293f9ceab5fac5c95e4"
        `);
        await queryRunner.query(`
            ALTER TABLE "social_accounts" DROP CONSTRAINT "FK_9d7750db228fba145bc885dc55e"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_social_posts_item"
        `);
        await queryRunner.query(`
            DROP TABLE "social_posts"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_social_accounts_poi"
        `);
        await queryRunner.query(`
            DROP TABLE "social_accounts"
        `);
    }

}
