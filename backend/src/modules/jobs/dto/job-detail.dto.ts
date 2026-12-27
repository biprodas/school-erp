import { Job } from '../entities/job.entity';

/** `GET /jobs/:id`: the job, with a signed URL when it produced a file. */
export class JobDetailDto extends Job {
  downloadUrl: string | null;
}
