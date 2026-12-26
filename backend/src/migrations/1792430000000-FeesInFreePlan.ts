import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The Free plan includes fees. `PlanSeeder` never overwrites an existing
 * row, so the stored `free` plan gets the module here.
 */
export class FeesInFreePlan1792430000000 implements MigrationInterface {
  name = 'FeesInFreePlan1792430000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "plans" SET "modules" = array_append("modules", 'fees')
       WHERE "code" = 'free' AND NOT ('fees' = ANY("modules"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "plans" SET "modules" = array_remove("modules", 'fees')
       WHERE "code" = 'free'`,
    );
  }
}
