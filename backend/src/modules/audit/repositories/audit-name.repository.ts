import { Inject, Injectable } from '@nestjs/common';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';

const STUDENT = `concat_ws(' ', s.first_name, s.middle_name, s.last_name)`;

/**
 * Names for the ids an audit row can hold. Deleted records stay readable
 * where they are only soft-deleted. `$1` the ids, `$2` the school, `$3` the
 * ids known to be this school's users.
 */
const NAMES_SQL = `
  SELECT u.id, coalesce(u.name, u.email, u.phone) AS name FROM users u
   WHERE u.id = ANY($1::uuid[]) AND (u.id = ANY($3::uuid[]) OR EXISTS (
     SELECT 1 FROM memberships m WHERE m.user_id = u.id AND m.org_id = $2))
  UNION ALL SELECT r.id, r.name FROM roles r
   WHERE r.id = ANY($1::uuid[]) AND r.org_id = $2
  UNION ALL SELECT s.id, ${STUDENT} FROM students s
   WHERE s.id = ANY($1::uuid[]) AND s.org_id = $2
  UNION ALL SELECT e.id, concat_ws(' ', e.first_name, e.last_name) FROM employees e
   WHERE e.id = ANY($1::uuid[]) AND e.org_id = $2
  UNION ALL SELECT g.id, g.name FROM guardians g
   WHERE g.id = ANY($1::uuid[]) AND g.org_id = $2
  UNION ALL SELECT y.id, y.name FROM academic_years y
   WHERE y.id = ANY($1::uuid[]) AND y.org_id = $2
  UNION ALL SELECT c.id, c.name FROM classes c
   WHERE c.id = ANY($1::uuid[]) AND c.org_id = $2
  UNION ALL SELECT x.id, concat_ws(' ', c.name, x.name) FROM sections x
    JOIN classes c ON c.id = x.class_id
   WHERE x.id = ANY($1::uuid[]) AND x.org_id = $2
  UNION ALL SELECT n.id, ${STUDENT} FROM student_enrollments n
    JOIN students s ON s.id = n.student_id
   WHERE n.id = ANY($1::uuid[]) AND n.org_id = $2
  UNION ALL SELECT l.id, ${STUDENT} FROM student_leave_requests l
    JOIN students s ON s.id = l.student_id
   WHERE l.id = ANY($1::uuid[]) AND l.org_id = $2
  UNION ALL SELECT a.id, concat_ws(' · ', c.name || ' ' || x.name, a.date::text)
    FROM attendance_registers a
    JOIN sections x ON x.id = a.section_id JOIN classes c ON c.id = x.class_id
   WHERE a.id = ANY($1::uuid[]) AND a.org_id = $2
  UNION ALL SELECT k.id, concat_ws(' · ', ex.name, sj.name, c.name || ' ' || x.name)
    FROM mark_sheets k
    JOIN exam_subjects es ON es.id = k.exam_subject_id
    JOIN exams ex ON ex.id = es.exam_id
    JOIN class_subjects cs ON cs.id = es.class_subject_id
    JOIN subjects sj ON sj.id = cs.subject_id
    JOIN sections x ON x.id = k.section_id JOIN classes c ON c.id = x.class_id
   WHERE k.id = ANY($1::uuid[]) AND k.org_id = $2
  UNION ALL SELECT p.id, p.component::text FROM exam_subject_components p
   WHERE p.id = ANY($1::uuid[]) AND p.org_id = $2
  UNION ALL SELECT d.id, concat_ws(' · ', d.name, c.name) FROM result_definitions d
    JOIN classes c ON c.id = d.class_id
   WHERE d.id = ANY($1::uuid[]) AND d.org_id = $2
  UNION ALL SELECT t.id, concat_ws(' · ', ${STUDENT}, d.name) FROM results t
    JOIN result_definitions d ON d.id = t.result_definition_id
    JOIN student_enrollments n ON n.id = t.enrollment_id
    JOIN students s ON s.id = n.student_id
   WHERE t.id = ANY($1::uuid[]) AND t.org_id = $2
  UNION ALL SELECT gs.id, gs.name FROM grading_systems gs
   WHERE gs.id = ANY($1::uuid[]) AND gs.org_id = $2
  UNION ALL SELECT f.id, concat_ws(' · ', f.serial, ${STUDENT}) FROM certificates f
    JOIN students s ON s.id = f.student_id
   WHERE f.id = ANY($1::uuid[]) AND f.org_id = $2
  UNION ALL SELECT i.id, concat_ws(' · ', i.number, ${STUDENT}) FROM invoices i
    JOIN students s ON s.id = i.student_id
   WHERE i.id = ANY($1::uuid[]) AND i.org_id = $2
  UNION ALL SELECT il.id, concat_ws(' · ', il.description, ${STUDENT})
    FROM invoice_lines il JOIN students s ON s.id = il.student_id
   WHERE il.id = ANY($1::uuid[]) AND il.org_id = $2
  UNION ALL SELECT pay.id, concat_ws(' · ', rc.number, ${STUDENT}) FROM payments pay
    LEFT JOIN receipts rc ON rc.payment_id = pay.id
    LEFT JOIN students s ON s.id = pay.student_id
   WHERE pay.id = ANY($1::uuid[]) AND pay.org_id = $2
  UNION ALL SELECT rc.id, concat_ws(' · ', rc.number, ${STUDENT}) FROM receipts rc
    JOIN payments pay ON pay.id = rc.payment_id
    LEFT JOIN students s ON s.id = pay.student_id
   WHERE rc.id = ANY($1::uuid[]) AND rc.org_id = $2
  UNION ALL SELECT sd.id, concat_ws(' · ', ${STUDENT}, dt.name) FROM student_discounts sd
    JOIN students s ON s.id = sd.student_id
    JOIN discount_types dt ON dt.id = sd.discount_type_id
   WHERE sd.id = ANY($1::uuid[]) AND sd.org_id = $2
  UNION ALL SELECT aj.id, concat_ws(' · ', i.number, ${STUDENT}) FROM adjustments aj
    JOIN invoices i ON i.id = aj.invoice_id JOIN students s ON s.id = i.student_id
   WHERE aj.id = ANY($1::uuid[]) AND aj.org_id = $2
  UNION ALL SELECT ep.id, ep.voucher_no FROM expenses ep
   WHERE ep.id = ANY($1::uuid[]) AND ep.org_id = $2`;

/**
 * Looks up names across the school's tables for the audit log, which
 * mentions every kind of record by id. Read-only SQL here rather than the
 * features' services: each of those records audit rows, so depending on
 * them would be circular.
 */
@Injectable()
export class AuditNameRepository {
  constructor(
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  /** @param knownUserIds users the log itself names (they may have left). */
  async namesOf(
    ids: string[],
    knownUserIds: string[],
  ): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows: { id: string; name: string | null }[] = await this.ds
      .getManager()
      .query(NAMES_SQL, [ids, this.ds.orgId, knownUserIds]);
    return new Map(
      rows.flatMap(({ id, name }) => (name ? [[id, name] as const] : [])),
    );
  }
}
