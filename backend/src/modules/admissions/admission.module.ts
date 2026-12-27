import { Module } from '@nestjs/common';
import { AccessScopeModule } from '~/modules/access-scope/access-scope.module';
import { EnrollmentModule } from '~/modules/enrollments/enrollment.module';
import { GuardianModule } from '~/modules/guardians/guardian.module';
import { RbacModule } from '~/modules/rbac/rbac.module';
import { SettingsModule } from '~/modules/settings/settings.module';
import { StudentModule } from '~/modules/students/student.module';
import { AdmissionController } from './admission.controller';
import { AdmissionService } from './admission.service';

/** `POST /admissions`: one student, their guardians and enrollment at once. */
@Module({
  imports: [
    RbacModule,
    AccessScopeModule,
    StudentModule,
    GuardianModule,
    EnrollmentModule,
    SettingsModule,
  ],
  controllers: [AdmissionController],
  providers: [AdmissionService],
})
export class AdmissionModule {}
