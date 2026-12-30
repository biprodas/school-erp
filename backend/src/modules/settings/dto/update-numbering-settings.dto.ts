import { IsBoolean } from 'class-validator';
import { IsNumberingPattern } from './settings-validators';

/**
 * Patterns use `{YYYY}`, `{YY}`, `{MM}`, `{CLASS}` (student IDs and rolls
 * only) and exactly one `{SEQ}` /
 * `{SEQ:n}` (e.g. `{YY}{CLASS}{SEQ:4}`). Changing one affects numbers
 * issued from then on; issued numbers stay as they are.
 */
export class UpdateNumberingSettingsDto {
  @IsNumberingPattern({ allowClass: true }) studentId?: string;
  @IsNumberingPattern() employeeId?: string;
  @IsNumberingPattern({ allowClass: true }) roll?: string;
  @IsNumberingPattern() receipt?: string;
  @IsNumberingPattern() invoice?: string;
  @IsNumberingPattern() certificate?: string;
  @IsNumberingPattern() voucher?: string;
  @IsBoolean() allowManualStudentId?: boolean;
}
