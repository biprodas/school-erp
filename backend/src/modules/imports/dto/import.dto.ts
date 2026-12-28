import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { ImportMode, ImportType } from '../enums/import.enum';

/** Form fields sent with the multipart `file` (`.xlsx` or `.csv`). */
export class StartImportDto {
  @IsEnum(ImportType)
  type: ImportType;

  @IsOptional()
  @IsEnum(ImportMode)
  mode?: ImportMode;

  /** Students: the session to enroll into (default: the current one). */
  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;

  /** Marks: the (draft) mark sheet to fill. */
  @IsOptional()
  @IsUUID('4')
  markSheetId?: string;
}

/**
 * The multipart body as the OpenAPI document shows it, so the generated
 * client sends the file. Multer takes `file` out of the body before
 * validation, so it isn't part of `StartImportDto`.
 */
export class StartImportBodyDto extends StartImportDto {
  @ApiProperty({ type: 'string', format: 'binary' })
  file: unknown;
}

export class TemplateQueryDto {
  /** Marks: the sheet whose students and components the template lists. */
  @IsOptional()
  @IsUUID('4')
  markSheetId?: string;
}

export class CommitImportDto {
  /** Overrides the mode chosen at upload. */
  @IsOptional()
  @IsEnum(ImportMode)
  mode?: ImportMode;
}

export class FilterImportDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(ImportType)
  type?: ImportType;
}
