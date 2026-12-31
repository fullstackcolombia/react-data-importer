/** Number kind of every cell style, in the order referenced by the `s` attribute (RD-03). */
import type { Task } from '../task';
import { classifyFormat, type NumberKind } from './number-format';
import { readPart } from './read-part';
import type { ZipArchive, ZipEntry } from './zip';

export async function readStyles(
  zip: ZipArchive,
  entry: ZipEntry,
  task: Task,
): Promise<NumberKind[]> {
  const codes = new Map<number, string>();
  const formatIds: number[] = [];
  // `<xf>` also appears under `cellStyleXfs`, which cells do not point to.
  let inCellFormats = false;
  await readPart(
    zip,
    entry,
    {
      open(name, attributes) {
        const id = Number(attributes.numFmtId ?? 0);
        if (name === 'numFmt') codes.set(id, attributes.formatCode ?? '');
        else if (name === 'cellXfs') inCellFormats = true;
        else if (name === 'xf' && inCellFormats) formatIds.push(id);
      },
      close(name) {
        if (name === 'cellXfs') inCellFormats = false;
      },
    },
    task,
  );
  return formatIds.map((id) => classifyFormat(id, codes.get(id)));
}
