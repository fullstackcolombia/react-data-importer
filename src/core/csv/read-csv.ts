/** Reads CSV, TSV and other delimited text (RD-02). Values stay as text. */
import { DataImporterError } from '../errors';
import { createSheetBuilder } from '../sheet-builder';
import type { Task } from '../task';
import type { ParsedWorkbook } from '../types';
import { detectDelimiter } from './delimiter';
import { decodeChunks, detectEncoding } from './encoding';
import { createCsvParser, type CsvParser } from './parser';

/** Excel writes and reads this first line to declare the delimiter. */
const SEPARATOR_LINE = /^"?sep=([^\r\n"])"?(\r\n|\r|\n|$)/i;

export async function readCsv(file: Blob, maxRows: number, task: Task): Promise<ParsedWorkbook> {
  const encoding = await detectEncoding(file, task);
  const builder = createSheetBuilder(maxRows);
  let index = 0;
  let parser: CsvParser | undefined;
  let consumed = 0;

  for await (let text of decodeChunks(file, encoding)) {
    if (text.includes('\0')) {
      throw new DataImporterError('UNSUPPORTED_FILE', 'The file is not a spreadsheet or text.');
    }
    consumed += text.length * (encoding.startsWith('utf-16') ? 2 : 1);
    if (!parser) {
      const declared = SEPARATOR_LINE.exec(text);
      if (declared) text = text.slice(declared[0].length);
      const delimiter = declared?.[1] ?? detectDelimiter(text);
      parser = createCsvParser(delimiter, (row) => builder.addRow(index++, row));
    }
    parser.write(text);
    task.report(consumed / file.size);
    await task.checkpoint();
  }
  parser?.end();
  return { sheets: [{ name: '', rows: await builder.finish(task) }] };
}
