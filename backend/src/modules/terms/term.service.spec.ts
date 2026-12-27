import { ConflictException } from '@nestjs/common';
import { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import { TermRepository } from './term.repository';
import { TermService } from './term.service';
import { Term } from './entities/term.entity';

describe('TermService', () => {
  let service: TermService;
  let repo: Record<string, jest.Mock>;
  let years: { findById: jest.Mock };

  beforeEach(() => {
    repo = {
      findByName: jest.fn().mockResolvedValue(null),
      findByIdOrFail: jest.fn(),
      saveNew: jest.fn((data: Partial<Term>) => Promise.resolve(data)),
      save: jest.fn((e) => Promise.resolve(e)),
      findOverlapping: jest.fn().mockResolvedValue(null),
      isUsedByExams: jest.fn().mockResolvedValue(false),
      deleteById: jest.fn(),
    };
    years = {
      findById: jest
        .fn()
        .mockResolvedValue({ startDate: '2026-01-01', endDate: '2026-12-31' }),
    };
    service = new TermService(
      repo as unknown as TermRepository,
      years as unknown as AcademicYearService,
    );
  });

  const half = {
    academicYearId: 'ay-1',
    name: 'Half-yearly',
    startDate: '2026-01-01',
    endDate: '2026-06-30',
  };

  it('creates a term inside its session', async () => {
    await service.create(half);

    expect(repo.saveNew).toHaveBeenCalledWith({ ...half, sortOrder: 0 });
  });

  it('rejects a term outside the session or ending before it starts', async () => {
    await expect(
      service.create({ ...half, endDate: '2027-01-15' }),
    ).rejects.toMatchObject({ response: { code: 'INVALID_DATE_RANGE' } });
    await expect(
      service.create({ ...half, startDate: '2026-07-01' }),
    ).rejects.toMatchObject({ response: { code: 'INVALID_DATE_RANGE' } });
  });

  it('rejects a duplicate name in the session', async () => {
    repo.findByName.mockResolvedValue({ id: 'other' });

    await expect(service.create(half)).rejects.toThrow(ConflictException);
    expect(repo.findByName).toHaveBeenCalledWith('ay-1', 'Half-yearly');
  });

  it('rejects dates another term of the session already covers', async () => {
    repo.findOverlapping.mockResolvedValue({ id: 'annual', name: 'Annual' });

    await expect(service.create(half)).rejects.toMatchObject({
      response: { code: 'TERM_OVERLAP' },
    });
    expect(repo.findOverlapping).toHaveBeenCalledWith(
      'ay-1',
      '2026-01-01',
      '2026-06-30',
      undefined,
    );
    expect(repo.saveNew).not.toHaveBeenCalled();
  });

  it('checks a moved term against the others, not itself', async () => {
    repo.findByIdOrFail.mockResolvedValue({ id: 't1', ...half });

    await service.update('t1', { endDate: '2026-05-31' });

    expect(repo.findOverlapping).toHaveBeenCalledWith(
      'ay-1',
      '2026-01-01',
      '2026-05-31',
      't1',
    );
  });

  it('keeps a term that exams belong to', async () => {
    repo.findByIdOrFail.mockResolvedValue({ id: 't1', ...half });
    repo.isUsedByExams.mockResolvedValue(true);

    await expect(service.remove('t1')).rejects.toMatchObject({
      response: { code: 'TERM_IN_USE' },
    });
    expect(repo.deleteById).not.toHaveBeenCalled();
  });
});
