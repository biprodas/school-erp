import { ForbiddenException } from '@nestjs/common';
import type { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { GuardianRelation } from '~/modules/guardians/enums/guardian-relation.enum';
import type { GuardianService } from '~/modules/guardians/services/guardian.service';
import type { StudentService } from '~/modules/students/services/student.service';
import { fakeTenantDataSource } from '~/tenancy/tenant-datasource.testing';
import { AdmissionService } from './admission.service';
import type { AdmitStudentDto } from './dto/admit-student.dto';

describe('AdmissionService', () => {
  let students: Record<string, jest.Mock>;
  let guardians: Record<string, jest.Mock>;
  let enrollments: Record<string, jest.Mock>;
  let service: AdmissionService;
  const sent: string[] = [];
  const account = (name: string) => ({
    sendMail: jest.fn(() => {
      sent.push(name);
      return Promise.resolve();
    }),
  });

  beforeEach(() => {
    sent.length = 0;
    students = {
      create: jest.fn().mockResolvedValue({ id: 's1', admissionNumber: 'S-1' }),
    };
    guardians = {
      assertMayWriteNid: jest.fn((dto: { nid?: string } | undefined, ok) => {
        if (dto?.nid && !ok) throw new ForbiddenException();
      }),
      findById: jest.fn((id: string) => Promise.resolve({ id })),
      findOrProvision: jest.fn(() =>
        Promise.resolve({
          guardian: { id: 'g-new' },
          created: true,
          account: account('guardian'),
        }),
      ),
      link: jest.fn(),
    };
    enrollments = {
      enroll: jest.fn().mockResolvedValue({
        enrollment: { id: 'e1' },
        account: account('student'),
      }),
    };
    service = new AdmissionService(
      students as unknown as StudentService,
      guardians as unknown as GuardianService,
      enrollments as unknown as EnrollmentService,
      fakeTenantDataSource(),
    );
  });

  const base: AdmitStudentDto = {
    student: { firstName: 'Rafi', lastName: 'Ahmed' },
    enrollment: { academicYearId: 'y1', classId: 'c6', sectionId: 'sec-a' },
  };
  const options = { canOverrideCapacity: false, canWriteGuardianNid: false };

  it('makes the student, links guardians, enrolls, then sends mail', async () => {
    const result = await service.admit(
      {
        ...base,
        guardians: [
          { guardianId: 'g-old', relation: GuardianRelation.FATHER },
          {
            createGuardian: { name: 'Mina Ahmed', phone: '01711000000' },
            relation: GuardianRelation.MOTHER,
            isPrimary: true,
          },
        ],
      },
      options,
    );

    expect(students.create).toHaveBeenCalledWith(
      { ...base.student, classId: 'c6' },
      { classId: 'c6', date: undefined },
    );
    expect(guardians.link).toHaveBeenNthCalledWith(1, 's1', 'g-old', {
      relation: GuardianRelation.FATHER,
      isPrimary: false,
    });
    expect(guardians.link).toHaveBeenNthCalledWith(2, 's1', 'g-new', {
      relation: GuardianRelation.MOTHER,
      isPrimary: true,
    });
    expect(enrollments.enroll).toHaveBeenCalledWith(
      expect.objectContaining({ studentId: 's1', sectionId: 'sec-a' }),
      { canOverrideCapacity: false },
    );
    expect(sent).toEqual(['guardian', 'student']);
    expect(result).toEqual({
      studentId: 's1',
      admissionNumber: 'S-1',
      enrollmentId: 'e1',
      guardianIds: ['g-old', 'g-new'],
    });
  });

  it('makes the first guardian primary when none is marked', async () => {
    await service.admit(
      {
        ...base,
        guardians: [
          { guardianId: 'g1', relation: GuardianRelation.FATHER },
          { guardianId: 'g2', relation: GuardianRelation.MOTHER },
        ],
      },
      options,
    );

    const primaries = (
      guardians.link.mock.calls as [string, string, { isPrimary: boolean }][]
    ).map((call) => call[2].isPrimary);
    expect(primaries).toEqual([true, false]);
  });

  it('sends no mail when the enrollment is refused', async () => {
    enrollments.enroll.mockRejectedValue(new Error('SECTION_FULL'));

    await expect(
      service.admit(
        {
          ...base,
          guardians: [
            {
              createGuardian: { name: 'Mina Ahmed' },
              relation: GuardianRelation.MOTHER,
            },
          ],
        },
        options,
      ),
    ).rejects.toThrow('SECTION_FULL');
    expect(sent).toEqual([]);
  });

  it.each([
    [
      'neither an id nor a new guardian',
      [{ relation: GuardianRelation.FATHER }],
      'GUARDIAN_CHOICE_REQUIRED',
    ],
    [
      'two primary contacts',
      [
        {
          guardianId: 'g1',
          relation: GuardianRelation.FATHER,
          isPrimary: true,
        },
        {
          guardianId: 'g2',
          relation: GuardianRelation.MOTHER,
          isPrimary: true,
        },
      ],
      'PRIMARY_GUARDIAN_REPEATED',
    ],
    [
      'the same guardian twice',
      [
        { guardianId: 'g1', relation: GuardianRelation.FATHER },
        { guardianId: 'g1', relation: GuardianRelation.OTHER },
      ],
      'GUARDIAN_REPEATED',
    ],
  ])('refuses %s', async (_, list, code) => {
    await expect(
      service.admit({ ...base, guardians: list }, options),
    ).rejects.toMatchObject({ response: { code } });
  });

  it("refuses a new guardian's NID without guardians:read_sensitive", async () => {
    await expect(
      service.admit(
        {
          ...base,
          guardians: [
            {
              createGuardian: { name: 'Mina', nid: '1234567890' },
              relation: GuardianRelation.MOTHER,
            },
          ],
        },
        options,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(students.create).not.toHaveBeenCalled();
  });
});
