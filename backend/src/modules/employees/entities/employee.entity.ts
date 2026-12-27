import {
  AfterLoad,
  BeforeInsert,
  BeforeUpdate,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { OrgScopedEntity } from '~/tenancy/org-scoped.entity';
import { User } from '~/modules/users/entities/user.entity';
import { Department } from '~/modules/departments/entities/department.entity';
import { Designation } from '~/modules/designations/entities/designation.entity';
import { StoredFile } from '~/modules/files/entities/stored-file.entity';
import { EncryptedColumn } from '~/shared/crypto/field-encryption';
import { EmployeeGender } from '../enums/employee-gender.enum';
import { EmployeeStatus } from '../enums/employee-status.enum';
import { EmploymentType } from '../enums/employment-type.enum';

/**
 * A staff directory entry (PRD 6.4), linked to the person's school
 * membership through `user_id` once they are invited.
 */
@Entity('employees')
// Partial: a soft-deleted employee doesn't block reusing the number.
@Index('uq_employees_org_employee_number', ['orgId', 'employeeNumber'], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
export class Employee extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Generated from the `numbering.employeeId` pattern unless given. */
  @Column({
    name: 'employee_number',
    type: 'varchar',
    length: 60,
  })
  employeeNumber: string;

  @Column({ name: 'first_name' })
  firstName: string;

  @Column({ name: 'last_name' })
  lastName: string;

  // virtual column
  fullName: string;

  /** Full name in Bangla. */
  @Column({ name: 'name_bn', type: 'varchar', length: 160, nullable: true })
  nameBn: string | null;

  /**
   * National ID, encrypted at rest: never filter or sort on it. Not
   * loaded with the record; `GET /employees/:id` adds it for holders of
   * `employees:read_sensitive`.
   */
  @Column({
    type: 'text',
    nullable: true,
    transformer: EncryptedColumn,
    select: false,
  })
  nid?: string | null;

  @Column({ name: 'photo_file_id', type: 'uuid', nullable: true })
  photoFileId: string | null;

  @ManyToOne(() => StoredFile, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'photo_file_id' })
  photoFile?: StoredFile | null;

  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  gender: EmployeeGender | null;

  @Column({ type: 'date', nullable: true })
  dob: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({ name: 'joining_date', type: 'date', nullable: true })
  joiningDate: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  qualification: string | null;

  @Column({ type: 'varchar', default: EmployeeStatus.ACTIVE })
  status: string;

  @Column({
    name: 'employment_type',
    type: 'varchar',
    length: 16,
    nullable: true,
  })
  employmentType: EmploymentType | null;

  @Column({ name: 'department_id', type: 'uuid', nullable: true })
  departmentId: string | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'department_id' })
  department?: Department | null;

  @Column({ name: 'designation_id', type: 'uuid', nullable: true })
  designationId: string | null;

  @ManyToOne(() => Designation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'designation_id' })
  designation?: Designation | null;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user?: User | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt?: Date;

  @AfterLoad()
  @BeforeInsert()
  @BeforeUpdate()
  syncFullName(): void {
    const parts = [this.firstName, this.lastName].filter(
      (p) => p != null && String(p).trim() !== '',
    );
    this.fullName = parts.join(' ');
  }
}
