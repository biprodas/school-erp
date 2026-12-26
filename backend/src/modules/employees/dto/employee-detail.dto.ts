import { Employee } from '../entities/employee.entity';

/** `GET /employees/:id`: the employee with a signed URL for the photo. */
export class EmployeeDetailDto extends Employee {
  photoUrl: string | null;
}
