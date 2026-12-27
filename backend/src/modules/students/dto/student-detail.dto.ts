import { Student } from '../entities/student.entity';

/** `GET /students/:id`: the student with a signed URL for the photo. */
export class StudentDetailDto extends Student {
  photoUrl: string | null;
}
