import { MigrationInterface, QueryRunner } from "typeorm";

export class Remembrance1795800000000 implements MigrationInterface {
    name = 'Remembrance1795800000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "remembered_people" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "name" character varying NOT NULL,
                "born_on" date,
                "died_on" date NOT NULL,
                "photo_url" character varying,
                "text" text,
                "messages_open" boolean NOT NULL DEFAULT true,
                "anniversary_reminder" boolean NOT NULL DEFAULT true,
                "reminded_on" date,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "poi_id" uuid,
                CONSTRAINT "PK_a0015ea717326a4b8bf0e6502f1" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_remembered_people_poi" ON "remembered_people" ("poi_id")
        `);
        await queryRunner.query(`
            CREATE TABLE "remembrance_messages" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "author_name" character varying,
                "body" text NOT NULL,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "person_id" uuid,
                "author_id" uuid,
                CONSTRAINT "PK_71f246ef8a19b6ae81bd25a210f" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_remembrance_messages_person" ON "remembrance_messages" ("person_id")
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_23c4e717610c49881e8939c216"
        `);
        await queryRunner.query(`
            ALTER TYPE "public"."active_modules_module_type_enum"
            ADD VALUE 'remembrance'
        `);
        await queryRunner.query(`
            ALTER TYPE "public"."poi_badges_link_module_enum"
            ADD VALUE 'remembrance'
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_23c4e717610c49881e8939c216" ON "active_modules" ("poi_id", "module_type")
        `);
        await queryRunner.query(`
            ALTER TABLE "remembered_people"
            ADD CONSTRAINT "FK_b72097f07b1002461899f4ea9a5" FOREIGN KEY ("poi_id") REFERENCES "pois"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "remembrance_messages"
            ADD CONSTRAINT "FK_b9ff141f4906a648660973248ec" FOREIGN KEY ("person_id") REFERENCES "remembered_people"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "remembrance_messages"
            ADD CONSTRAINT "FK_d5422c11748644e103c814eff17" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "remembrance_messages" DROP CONSTRAINT "FK_d5422c11748644e103c814eff17"
        `);
        await queryRunner.query(`
            ALTER TABLE "remembrance_messages" DROP CONSTRAINT "FK_b9ff141f4906a648660973248ec"
        `);
        await queryRunner.query(`
            ALTER TABLE "remembered_people" DROP CONSTRAINT "FK_b72097f07b1002461899f4ea9a5"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_23c4e717610c49881e8939c216"
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."poi_badges_link_module_enum_old" AS ENUM(
                'donations',
                'events',
                'announcements',
                'prayer_requests',
                'livestreams',
                'community',
                'requests',
                'mass_intentions',
                'daily_readings',
                'messages'
            )
        `);
        await queryRunner.query(`
            ALTER TABLE "poi_badges"
            ALTER COLUMN "link_module" TYPE "public"."poi_badges_link_module_enum_old" USING "link_module"::"text"::"public"."poi_badges_link_module_enum_old"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."poi_badges_link_module_enum"
        `);
        await queryRunner.query(`
            ALTER TYPE "public"."poi_badges_link_module_enum_old"
            RENAME TO "poi_badges_link_module_enum"
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."active_modules_module_type_enum_old" AS ENUM(
                'donations',
                'events',
                'announcements',
                'prayer_requests',
                'livestreams',
                'community',
                'requests',
                'mass_intentions',
                'daily_readings',
                'messages'
            )
        `);
        await queryRunner.query(`
            ALTER TABLE "active_modules"
            ALTER COLUMN "module_type" TYPE "public"."active_modules_module_type_enum_old" USING "module_type"::"text"::"public"."active_modules_module_type_enum_old"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."active_modules_module_type_enum"
        `);
        await queryRunner.query(`
            ALTER TYPE "public"."active_modules_module_type_enum_old"
            RENAME TO "active_modules_module_type_enum"
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_23c4e717610c49881e8939c216" ON "active_modules" USING btree ("module_type", "poi_id")
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_remembrance_messages_person"
        `);
        await queryRunner.query(`
            DROP TABLE "remembrance_messages"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_remembered_people_poi"
        `);
        await queryRunner.query(`
            DROP TABLE "remembered_people"
        `);
    }

}
