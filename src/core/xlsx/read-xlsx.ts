/** Reads every visible worksheet of an `.xlsx` package (RD-03). */
import { createSheetBuilder } from '../sheet-builder';
import type { Task } from '../task';
import type { ParsedSheet, ParsedWorkbook } from '../types';
import { readSharedStrings } from './shared-strings';
import { readSheet } from './sheet';
import { readStyles } from './styles';
import { readWorkbook } from './workbook';
import { openZip } from './zip';

export async function readXlsx(file: Blob, maxRows: number, task: Task): Promise<ParsedWorkbook> {
  const zip = await openZip(file);
  const workbook = await readWorkbook(zip, task);
  const { sharedStrings, styles } = workbook;

  const parts = [sharedStrings, ...workbook.sheets.map(({ entry }) => entry)];
  const total = parts.reduce((sum, entry) => sum + (entry?.declaredSize ?? 0), 0);
  let read = 0;
  // Declared sizes may lie, so progress stays below 1 until the end.
  const onBytes = (count: number) => {
    read += count;
    if (total > 0) task.report(Math.min(0.99, read / total));
  };

  const context = {
    date1904: workbook.date1904,
    styles: styles ? await readStyles(zip, styles, task) : [],
    strings: sharedStrings ? await readSharedStrings(zip, sharedStrings, task, onBytes) : [],
  };
  const sheets: ParsedSheet[] = [];
  for (const { name, entry } of workbook.sheets) {
    const builder = createSheetBuilder(maxRows);
    await readSheet(zip, entry, builder, context, task, onBytes);
    sheets.push({ name, rows: await builder.finish(task) });
  }
  return { sheets };
}
