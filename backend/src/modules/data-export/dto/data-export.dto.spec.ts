import type { Job } from '~/modules/jobs/entities/job.entity';
import { JobStatus } from '~/modules/jobs/enums/job-status.enum';
import { DataExportDto, EXPORT_LOST_AFTER_MS } from './data-export.dto';

const createdAt = new Date('2026-12-30T06:00:00Z');
const job = (over: Partial<Job>) =>
  ({
    id: 'j1',
    status: JobStatus.RUNNING,
    createdAt,
    finishedAt: null,
    result: null,
    ...over,
  }) as Job;
const later = createdAt.getTime() + EXPORT_LOST_AFTER_MS + 1;

describe('DataExportDto', () => {
  it('counts what a finished export holds', () => {
    const item = DataExportDto.from(
      job({ status: JobStatus.SUCCEEDED, result: { tables: 3, rows: 40 } }),
      later,
    );
    expect(item).toMatchObject({ status: 'succeeded', tables: 3, rows: 40 });
    expect(DataExportDto.isUnderWay(item)).toBe(false);
  });

  it('gives up on an export that never finished', () => {
    const fresh = DataExportDto.from(job({}), createdAt.getTime() + 1000);
    expect(DataExportDto.isUnderWay(fresh)).toBe(true);
    expect(DataExportDto.from(job({}), later)).toMatchObject({
      status: 'failed',
      tables: null,
    });
  });
});
