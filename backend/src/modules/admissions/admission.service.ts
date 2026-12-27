import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { ProvisionResult } from '~/modules/auth/services/invite.service';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { GuardianService } from '~/modules/guardians/services/guardian.service';
import { StudentService } from '~/modules/students/services/student.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import {
  AdmissionGuardianDto,
  AdmissionResultDto,
  AdmitStudentDto,
} from './dto/admit-student.dto';

export interface AdmissionOptions {
  /** Holds `enrollments:override_capacity`. */
  canOverrideCapacity: boolean;
  /** Holds `guardians:read_sensitive` (new guardians' NIDs). */
  canWriteGuardianNid: boolean;
}

/**
 * Admits one student (PRD 6.6): the student with an ID from the school's
 * pattern, their guardians (existing ones linked, new ones given a portal
 * login) and their enrollment, in one transaction, so a refused
 * enrollment (full section, roll taken) leaves nothing half-made. Account
 * emails go out after it commits.
 */
@Injectable()
export class AdmissionService {
  constructor(
    private readonly students: StudentService,
    private readonly guardians: GuardianService,
    private readonly enrollments: EnrollmentService,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  async admit(
    dto: AdmitStudentDto,
    options: AdmissionOptions,
  ): Promise<AdmissionResultDto> {
    const guardians = dto.guardians ?? [];
    const primary = this.checkGuardians(guardians);
    for (const g of guardians) {
      this.guardians.assertMayWriteNid(
        g.createGuardian,
        options.canWriteGuardianNid,
      );
    }

    const mails: ProvisionResult[] = [];
    const result = await this.ds.runInTransaction(async () => {
      const { enrollment } = dto;
      const student = await this.students.create(
        { ...dto.student, classId: enrollment.classId },
        { classId: enrollment.classId, date: dto.student.admissionDate },
      );

      const guardianIds: string[] = [];
      for (const [index, g] of guardians.entries()) {
        let guardianId: string;
        if (g.guardianId) {
          guardianId = (await this.guardians.findById(g.guardianId)).id;
        } else {
          const made = await this.guardians.findOrProvision(g.createGuardian!);
          if (made.account) mails.push(made.account);
          guardianId = made.guardian.id;
        }
        if (guardianIds.includes(guardianId)) {
          throw new BadRequestException({
            message: 'The same guardian is listed twice',
            code: 'GUARDIAN_REPEATED',
          });
        }
        await this.guardians.link(student.id, guardianId, {
          relation: g.relation,
          isPrimary: index === primary,
        });
        guardianIds.push(guardianId);
      }

      const enrolled = await this.enrollments.enroll(
        {
          studentId: student.id,
          academicYearId: enrollment.academicYearId,
          classId: enrollment.classId,
          sectionId: enrollment.sectionId,
          subjectGroupId: enrollment.subjectGroupId,
          rollNo: enrollment.rollNo,
          overrideCapacity: enrollment.overrideCapacity,
        },
        { canOverrideCapacity: options.canOverrideCapacity },
      );
      if (enrolled.account) mails.push(enrolled.account);

      return {
        studentId: student.id,
        admissionNumber: student.admissionNumber,
        enrollmentId: enrolled.enrollment.id,
        guardianIds,
      };
    });

    for (const mail of mails) await mail.sendMail();
    return result;
  }

  /** Each entry names one guardian; returns the primary one's index. */
  private checkGuardians(guardians: AdmissionGuardianDto[]): number {
    for (const g of guardians) {
      if (!g.guardianId === !g.createGuardian) {
        throw new BadRequestException({
          message: 'Give each guardian either guardianId or createGuardian',
          code: 'GUARDIAN_CHOICE_REQUIRED',
        });
      }
    }
    const marked = guardians.filter((g) => g.isPrimary).length;
    if (marked > 1) {
      throw new BadRequestException({
        message: 'Only one guardian can be the primary contact',
        code: 'PRIMARY_GUARDIAN_REPEATED',
      });
    }
    const index = guardians.findIndex((g) => g.isPrimary);
    return index === -1 ? 0 : index;
  }
}
