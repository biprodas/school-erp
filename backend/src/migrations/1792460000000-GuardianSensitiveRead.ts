import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `guardians:read_sensitive` (a guardian's NID) joins the catalog.
 * Existing schools' system `admin` roles get it, as new schools' do from
 * the seed (the admin role holds every staff key); no other role gets it.
 */
export class GuardianSensitiveRead1792460000000 implements MigrationInterface {
  name = 'GuardianSensitiveRead1792460000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles"
       SET "permissions" = array_append("permissions", 'guardians:read_sensitive'),
           "updated_at" = now()
       WHERE "is_system" AND "name" = 'admin'
         AND NOT ('guardians:read_sensitive' = ANY("permissions"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles"
       SET "permissions" = array_remove("permissions", 'guardians:read_sensitive')`,
    );
  }
}
