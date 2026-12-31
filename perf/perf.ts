/**
 * Manual measurements (`npm run test:perf`), outside the test suite because they depend on the
 * machine: longest block of the event loop while reading and validating 50 000 × 10, and the
 * cost of editing one cell.
 */
import { parseFile, type ImportField } from '../src';
import { createTask } from '../src/core/task';
import { createImportModel } from '../src/core/validate/model';
import { largeCsv, largeSheetData, LARGE_ROWS } from '../tests/large-data';
import { sheetXlsx } from '../tests/zip-helper';

async function measure(label: string, work: () => Promise<unknown>) {
  await new Promise((resolve) => setTimeout(resolve, 500));
  let longest = 0;
  let last = performance.now();
  const started = last;
  const beat = () => {
    const now = performance.now();
    longest = Math.max(longest, now - last);
    last = now;
    timer = setTimeout(beat);
  };
  let timer = setTimeout(beat);
  await work();
  clearTimeout(timer);
  beat();
  clearTimeout(timer);
  const total = performance.now() - started;
  console.info(`${label}: total ${total.toFixed(0)} ms, longest block ${longest.toFixed(0)} ms`);
}

const fields: ImportField[] = Array.from({ length: 10 }, (_, i) => ({
  key: `f${i}`,
  label: `Field ${i}`,
  type: i % 2 ? 'integer' : 'text',
  required: true,
  unique: i === 0,
}));
const mapping = Object.fromEntries(fields.map(({ key }, i) => [key, i]));

const csv = new Blob([largeCsv()]);
const xlsx = await sheetXlsx(largeSheetData());
for (let round = 1; round <= 3; round += 1) {
  await measure(`read csv #${round}`, () => parseFile(csv));
  await measure(`read xlsx #${round}`, () => parseFile(xlsx));
}

const rows = (await parseFile(xlsx)).sheets[0]?.rows.slice(1) ?? [];
let model: Awaited<ReturnType<typeof createImportModel>> | undefined;
await measure('validate', async () => {
  model = await createImportModel(rows, fields, { mapping }, createTask());
});

const edits = 1000;
const started = performance.now();
for (let i = 0; i < edits; i += 1) {
  model?.setCell((i * 37) % LARGE_ROWS, 'f0', i % 2 ? 'valor 1-0' : `new ${i}`);
}
console.info(`edit one cell: ${((performance.now() - started) / edits).toFixed(3)} ms on average`);
