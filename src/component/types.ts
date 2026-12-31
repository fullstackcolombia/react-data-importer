/** Public types of `<DataImporter>` (RD-01). */
import type { CSSProperties } from 'react';
import type { DataImporterError } from '../core/errors';
import type {
  CellIssue,
  CellValue,
  ColumnMapping,
  DateFormat,
  FileKind,
  ImportField,
  ImportResult,
  NumberFormat,
} from '../core/types';
import type { Labels } from './labels';

export type ImportStep = 'upload' | 'sheet' | 'mapping' | 'review' | 'done';

export interface DataImporterProps<T = Record<string, CellValue>> {
  fields: ImportField[];
  /** Issues returned by the server are shown back in the table. */
  onComplete: (
    result: ImportResult<T>,
  ) => void | { issues: CellIssue[] } | Promise<void | { issues: CellIssue[] }>;
  /** Start with an already chosen file. */
  file?: File | Blob;
  mapping?: ColumnMapping;
  defaultMapping?: ColumnMapping;
  onMappingChange?: (mapping: ColumnMapping) => void;
  onStepChange?: (step: ImportStep) => void;
  /** Without it there is no Cancel button. */
  onCancel?: () => void;
  onError?: (error: DataImporterError) => void;
  accept?: FileKind[];
  maxFileSize?: number;
  maxRows?: number;
  invalidRows?: 'block' | 'skip';
  numberFormat?: NumberFormat;
  dateFormat?: DateFormat;
  /** Shows the "download template" button. */
  template?: boolean;
  theme?: 'light' | 'dark' | 'auto';
  locale?: 'en' | 'es';
  /** Replaces any of the texts of the chosen locale. */
  labels?: Partial<Labels>;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Imperative API exposed through `ref`. */
export interface DataImporterHandle {
  reset(): void;
  openFileDialog(): void;
  getStep(): ImportStep;
}
