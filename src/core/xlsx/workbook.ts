/**
 * Resolves the package structure (RD-03): visible worksheets in workbook order, their parts and
 * the shared parts, all located through relationships.
 */
import { corrupt, DataImporterError } from '../errors';
import type { Task } from '../task';
import { readPart } from './read-part';
import { decodeEscapes } from './rich-text';
import type { ZipArchive, ZipEntry } from './zip';

interface Relation {
  type: string;
  path: string;
}

export interface Workbook {
  date1904: boolean;
  sheets: { name: string; entry: ZipEntry }[];
  sharedStrings?: ZipEntry;
  styles?: ZipEntry;
}

/** Resolves a relationship target against the folder of the part that declares it. */
function resolvePath(folder: string, target: string): string {
  const parts = target.startsWith('/') ? [] : folder.split('/').filter(Boolean);
  for (const part of target.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '' && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

/** Relationships of `source` (`''` for the package), keyed by id. */
async function readRelations(zip: ZipArchive, source: string, task: Task) {
  const folder = source.slice(0, source.lastIndexOf('/') + 1);
  const entry = zip.find(`${folder}_rels/${source.slice(folder.length)}.rels`);
  const relations = new Map<string, Relation>();
  if (!entry) return relations;
  await readPart(
    zip,
    entry,
    {
      open(name, { Id, Type, Target }) {
        if (name !== 'Relationship' || !Id || !Target) return;
        relations.set(Id, { type: Type ?? '', path: resolvePath(folder, Target) });
      },
    },
    task,
  );
  return relations;
}

const notExcel = () =>
  new DataImporterError('UNSUPPORTED_FILE', 'The file is not an Excel (.xlsx) workbook.');

async function findWorkbookPath(zip: ZipArchive, task: Task): Promise<string> {
  const relations = await readRelations(zip, '', task);
  const main = [...relations.values()].find(({ type }) => type.endsWith('/officeDocument'));
  const path = main?.path ?? 'xl/workbook.xml';
  // Word, PowerPoint, OpenDocument and binary (.xlsb) packages all end up here.
  if (!/workbook[^/]*\.xml$/i.test(path) || !zip.find(path)) throw notExcel();
  return path;
}

export async function readWorkbook(zip: ZipArchive, task: Task): Promise<Workbook> {
  const path = await findWorkbookPath(zip, task);
  const relations = await readRelations(zip, path, task);
  const declared: { name: string; id: string }[] = [];
  let date1904 = false;
  await readPart(
    zip,
    zip.find(path) as ZipEntry,
    {
      open(element, attributes) {
        if (element === 'workbookPr') {
          date1904 = attributes.date1904 === '1' || attributes.date1904 === 'true';
        }
        if (element !== 'sheet' || (attributes.state ?? 'visible') !== 'visible') return;
        declared.push({ name: decodeEscapes(attributes.name ?? ''), id: attributes.id ?? '' });
      },
    },
    task,
  );

  const sheets = declared.flatMap(({ name, id }) => {
    const relation = relations.get(id);
    if (!relation) throw corrupt('a sheet is missing');
    // Chart and dialog sheets hold no cells.
    if (!relation.type.endsWith('/worksheet')) return [];
    const entry = zip.find(relation.path);
    if (!entry) throw corrupt('a sheet is missing');
    return [{ name, entry }];
  });
  const shared = (kind: string) => {
    const relation = [...relations.values()].find(({ type }) => type.endsWith(`/${kind}`));
    return relation && zip.find(relation.path);
  };
  return { date1904, sheets, sharedStrings: shared('sharedStrings'), styles: shared('styles') };
}
