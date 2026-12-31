/** The shared string table of a workbook (RD-03). */
import type { Task } from '../task';
import { readPart } from './read-part';
import { createRichText } from './rich-text';
import type { ZipArchive, ZipEntry } from './zip';

export async function readSharedStrings(
  zip: ZipArchive,
  entry: ZipEntry,
  task: Task,
  onBytes: (count: number) => void,
): Promise<string[]> {
  const strings: string[] = [];
  const rich = createRichText();
  await readPart(
    zip,
    entry,
    {
      open(name) {
        if (name === 'si') rich.reset();
        else rich.open(name);
      },
      close(name) {
        if (name === 'si') strings.push(rich.value());
        else rich.close(name);
      },
      text: rich.text,
    },
    task,
    onBytes,
  );
  return strings;
}
