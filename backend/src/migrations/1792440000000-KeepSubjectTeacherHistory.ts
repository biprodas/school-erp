import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Teacher assignments are history (ended rows are kept): removing a
 * subject from a class no longer deletes its subject teachers. The
 * service refuses it (`CLASS_SUBJECT_HAS_TEACHERS`); the key backs that
 * up. NO ACTION, not RESTRICT, so deleting a whole school (which cascades
 * through both tables in one statement) still works.
 */
export class KeepSubjectTeacherHistory1792440000000 implements MigrationInterface {
  name = 'KeepSubjectTeacherHistory1792440000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subject_teachers" DROP CONSTRAINT "FK_a4c1bd8e9bb2b3b496e0e162fbe"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subject_teachers" ADD CONSTRAINT "FK_a4c1bd8e9bb2b3b496e0e162fbe" FOREIGN KEY ("class_subject_id") REFERENCES "class_subjects"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subject_teachers" DROP CONSTRAINT "FK_a4c1bd8e9bb2b3b496e0e162fbe"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subject_teachers" ADD CONSTRAINT "FK_a4c1bd8e9bb2b3b496e0e162fbe" FOREIGN KEY ("class_subject_id") REFERENCES "class_subjects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
