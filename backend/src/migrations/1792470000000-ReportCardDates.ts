import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * When a result's report card was made and its remarks last changed, so a
 * card older than its remarks can be told apart. A card made before the
 * result was last worked out may carry other marks: it is taken off the
 * result, as tabulation does from now on.
 */
export class ReportCardDates1792470000000 implements MigrationInterface {
  name = 'ReportCardDates1792470000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "results"
       ADD COLUMN IF NOT EXISTS "remarks_at" TIMESTAMP WITH TIME ZONE,
       ADD COLUMN IF NOT EXISTS "report_card_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `UPDATE "results" r SET "report_card_at" = f."created_at"
       FROM "files" f
       WHERE f."id" = r."report_card_file_id" AND r."report_card_at" IS NULL
         AND f."created_at" >= r."computed_at"`,
    );
    await queryRunner.query(
      `UPDATE "results" SET "report_card_file_id" = NULL
       WHERE "report_card_file_id" IS NOT NULL AND "report_card_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "results" DROP COLUMN "report_card_at", DROP COLUMN "remarks_at"`,
    );
  }
}
