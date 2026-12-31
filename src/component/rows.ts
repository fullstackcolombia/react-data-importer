/** Reads the review model together with the server's issues (RD-11, RD-12). */
import type { CellIssue, CellValue, ImportField } from '../core/types';
import type { MessageProvider } from '../core/validate/messages';
import type { ImportModel } from '../core/validate/model';
import type { ServerIssues } from './hooks/useReview';

/** The same model with its issues written in the current language. */
export function localize(model: ImportModel, messages: MessageProvider): ImportModel {
  const translate = (issue: CellIssue): CellIssue =>
    issue.params ? { ...issue, message: messages(issue.code, issue.params) } : issue;
  return {
    ...model,
    getIssue(id, key) {
      const issue = model.getIssue(id, key);
      return issue && translate(issue);
    },
    getRow(id) {
      const row = model.getRow(id);
      return { ...row, issues: row.issues.map(translate) };
    },
  };
}

export function issueOf(
  model: ImportModel,
  server: ServerIssues,
  id: number,
  key: string,
): CellIssue | undefined {
  const own = model.getIssue(id, key);
  if (own) return own;
  const message = server.cells.get(id)?.get(key);
  return message === undefined
    ? undefined
    : { row: model.rowNumber(id), key, code: 'server', message };
}

export const hasIssue = (model: ImportModel, server: ServerIssues, id: number) =>
  model.errorRows().has(id) || server.cells.has(id);

export function countErrors(model: ImportModel, server: ServerIssues): number {
  let count = model.errorRows().size;
  for (const id of server.cells.keys()) if (!model.errorRows().has(id)) count += 1;
  return count;
}

export interface FullRow {
  id: number;
  row: number;
  values: Record<string, CellValue>;
  issues: CellIssue[];
}

export function fullRow(
  model: ImportModel,
  server: ServerIssues,
  fields: ImportField[],
  id: number,
): FullRow {
  const { row, values } = model.getRow(id);
  const issues = fields.flatMap(({ key }) => issueOf(model, server, id, key) ?? []);
  return { id, row, values, issues };
}
