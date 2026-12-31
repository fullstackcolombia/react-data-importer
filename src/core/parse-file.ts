/** Entry point of the reading engine (RD-02 to RD-04). */
import { readCsv } from './csv/read-csv';
import { detectContainer } from './detect';
import { corrupt, DataImporterError } from './errors';
import { createTask } from './task';
import type { FileKind, ParsedWorkbook, ParseOptions } from './types';
import { readXlsx } from './xlsx/read-xlsx';

const DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024;
const DEFAULT_MAX_ROWS = 50_000;

const emptyFile = () => new DataImporterError('EMPTY_FILE', 'The file has no data.');

async function read(file: Blob, options: ParseOptions): Promise<ParsedWorkbook> {
  const {
    accept = ['csv', 'tsv', 'xlsx'],
    maxFileSize = DEFAULT_MAX_FILE_SIZE,
    maxRows = DEFAULT_MAX_ROWS,
  } = options;
  const task = createTask(options.signal, options.onProgress);
  await task.checkpoint();
  if (file.size > maxFileSize) {
    throw new DataImporterError('FILE_TOO_LARGE', `The file is larger than ${maxFileSize} bytes.`);
  }
  if (file.size === 0) throw emptyFile();

  const container = await detectContainer(file);
  const kinds: FileKind[] = container === 'zip' ? ['xlsx'] : ['csv', 'tsv'];
  if (!kinds.some((kind) => accept.includes(kind))) {
    throw new DataImporterError('UNSUPPORTED_FILE', 'This type of file is not accepted.');
  }
  const reader = container === 'zip' ? readXlsx : readCsv;
  const workbook = await reader(file, maxRows, task);
  if (workbook.sheets.every((sheet) => sheet.rows.length === 0)) throw emptyFile();
  await task.checkpoint();
  task.report(1);
  return workbook;
}

/**
 * Reads a CSV, TSV or `.xlsx` file without any user interface.
 *
 * @param file A `File` or `Blob`; its type is detected from the content.
 * @param options Limits, cancellation and progress.
 * @returns The visible sheets, in workbook order.
 * @throws {DataImporterError} For any file that cannot be read.
 * @throws {DOMException} `AbortError` when `options.signal` is aborted.
 */
export async function parseFile(file: Blob, options: ParseOptions = {}): Promise<ParsedWorkbook> {
  try {
    return await read(file, options);
  } catch (error) {
    if (error instanceof DataImporterError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw corrupt('it could not be read', error);
  }
}
