import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { OrgScopedEntity } from '~/tenancy/org-scoped.entity';
import { StoredFile } from '~/modules/files/entities/stored-file.entity';
import type { RowError } from '~/shared/spreadsheet/spreadsheet';
import { ImportMode, ImportStatus, ImportType } from '../enums/import.enum';

/** A problem with one cell or row (`RowError`). */
export class ImportRowError implements RowError {
  /** 1-based row number as the user sees it in Excel. */
  row: number;
  column: string;
  /**
   * `REQUIRED`, `INVALID_NUMBER`, `INVALID_DATE`, `INVALID_BOOLEAN`,
   * `INVALID_OPTION` or `MISSING_COLUMN` from parsing; importers add their
   * own (`UNKNOWN_CLASS`, `DUPLICATE_IN_FILE`, …).
   */
  code: string;
  message: string;
}

/** One spreadsheet row as validated, and what committing it did. */
export class ImportRow {
  /** Row number as the user sees it in Excel. */
  row: number;
  values: Record<string, unknown>;
  status: 'valid' | 'invalid' | 'committed' | 'skipped';
  errors: ImportRowError[];
  /** Ids made by the commit (student, enrollment, guardians, employee). */
  result?: Record<string, unknown>;
}

export class ImportTotals {
  rows: number;
  valid: number;
  invalid: number;
  committed?: number;
  skipped?: number;
}

/**
 * An Excel import (PRD 6.2): uploaded, validated row by row in a job
 * (preview with errors), then committed in another.
 */
@Entity('imports')
@Index('idx_imports_org_created', ['orgId', 'createdAt'])
export class ImportBatch extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 16 })
  type: ImportType;

  @Column({ name: 'file_id', type: 'uuid', nullable: true })
  fileId: string | null;

  @ManyToOne(() => StoredFile, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'file_id' })
  file?: StoredFile | null;

  @Column({ type: 'varchar', length: 16, default: ImportStatus.UPLOADED })
  status: ImportStatus;

  @Column({ type: 'varchar', length: 16, default: ImportMode.ALL_OR_NOTHING })
  mode: ImportMode;

  /** Students: the session they are enrolled in. */
  @Column({ name: 'academic_year_id', type: 'uuid', nullable: true })
  academicYearId: string | null;

  /** Marks: the mark sheet they go into. */
  @Column({ name: 'mark_sheet_id', type: 'uuid', nullable: true })
  markSheetId: string | null;

  @Column({ type: 'jsonb', nullable: true })
  totals: ImportTotals | null;

  /** Every row error, for the preview (also on each row). */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  errors: ImportRowError[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  rows: ImportRow[];

  /** Why the import failed as a whole (bad file, commit error). */
  @Column({ name: 'failure', type: 'text', nullable: true })
  failure: string | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @Column({ name: 'committed_at', type: 'timestamptz', nullable: true })
  committedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
