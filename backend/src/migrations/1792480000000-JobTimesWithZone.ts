import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * When a job was made is a moment, not a wall clock: without a zone it was
 * read in the server's own time zone, hours off outside UTC. The values
 * were written by the database's `now()` in UTC.
 */
export class JobTimesWithZone1792480000000 implements MigrationInterface {
  name = 'JobTimesWithZone1792480000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "jobs"
       ALTER COLUMN "created_at" TYPE TIMESTAMP WITH TIME ZONE USING "created_at" AT TIME ZONE 'UTC',
       ALTER COLUMN "updated_at" TYPE TIMESTAMP WITH TIME ZONE USING "updated_at" AT TIME ZONE 'UTC'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "jobs"
       ALTER COLUMN "created_at" TYPE TIMESTAMP USING "created_at" AT TIME ZONE 'UTC',
       ALTER COLUMN "updated_at" TYPE TIMESTAMP USING "updated_at" AT TIME ZONE 'UTC'`,
    );
  }
}
