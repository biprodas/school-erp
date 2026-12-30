import type { Job } from '~/modules/jobs/entities/job.entity';
import { JobStatus } from '~/modules/jobs/enums/job-status.enum';

/** Past this an unfinished export was lost (a restart, a crash). */
export const EXPORT_LOST_AFTER_MS = 60 * 60_000;

/** One full export. Its file comes from `GET /jobs/:id` (`downloadUrl`). */
export class DataExportDto {
  /** The job's id. */
  id: string;
  /** `failed` too when it never finished. */
  status: JobStatus;
  createdAt: Date;
  finishedAt: Date | null;
  /** Spreadsheets in the zip, once it is made. */
  tables: number | null;
  /** Rows over all of them. */
  rows: number | null;

  static from(job: Job, now = Date.now()): DataExportDto {
    const unfinished =
      job.status === JobStatus.QUEUED || job.status === JobStatus.RUNNING;
    const lost =
      unfinished && now - job.createdAt.getTime() > EXPORT_LOST_AFTER_MS;
    const count = (key: string) => {
      const value = job.result?.[key];
      return typeof value === 'number' ? value : null;
    };
    return Object.assign(new DataExportDto(), {
      id: job.id,
      status: lost ? JobStatus.FAILED : job.status,
      createdAt: job.createdAt,
      finishedAt: job.finishedAt,
      tables: count('tables'),
      rows: count('rows'),
    });
  }

  static isUnderWay(this: void, item: DataExportDto): boolean {
    return (
      item.status === JobStatus.QUEUED || item.status === JobStatus.RUNNING
    );
  }
}
