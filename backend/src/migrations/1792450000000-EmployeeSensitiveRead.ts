import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `employees:read_sensitive` (a staff member's NID) joins the catalog.
 * Existing schools' system `admin` roles get it, as new schools' do from
 * the seed (the admin role holds every staff key); no other role gets it.
 */
export class EmployeeSensitiveRead1792450000000 implements MigrationInterface {
  name = 'EmployeeSensitiveRead1792450000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles"
       SET "permissions" = array_append("permissions", 'employees:read_sensitive'),
           "updated_at" = now()
       WHERE "is_system" AND "name" = 'admin'
         AND NOT ('employees:read_sensitive' = ANY("permissions"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles"
       SET "permissions" = array_remove("permissions", 'employees:read_sensitive')`,
    );
  }
}
