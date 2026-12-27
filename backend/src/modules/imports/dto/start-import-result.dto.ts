import { Job } from '~/modules/jobs/entities/job.entity';
import { ImportBatch } from '../entities/import.entity';

/** The uploaded import and the job validating it (poll `GET /jobs/:id`). */
export class StartImportResultDto {
  import: ImportBatch;
  job: Job;
}
