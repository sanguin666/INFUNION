import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The app moved to a new Expo project and Firebase project (Seb, 1 Dec
 * 2026): every phone registered so far is on an older build that can't
 * receive notifications, and mixing them with new phones made Expo refuse
 * whole sends. They are forgotten; each phone registers again from the new
 * APK. Bells and follows of phones without an account go with them.
 */
export class ForgetOldBuildPhones1795600000000 implements MigrationInterface {
  name = 'ForgetOldBuildPhones1795600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "push_tokens"`);
  }

  public async down(): Promise<void> {
    // The old phones can't come back.
  }
}
