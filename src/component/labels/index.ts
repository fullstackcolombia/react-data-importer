/** Texts of the component and of the cell issues (RD-14). */
import type { ErrorCode } from '../../core/errors';
import type { IssueParams, MessageProvider } from '../../core/validate/messages';
import type { FieldType, IssueCode } from '../../core/types';
import { en, type Labels } from './en';
import { es } from './es';

export type { Labels };
export const LABELS: Record<'en' | 'es', Labels> = { en, es };

export function fill(template: string, values: Record<string, string | number | undefined>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
}

/** Spanish numbers are written the Colombian way. */
export const formatCount = (count: number, locale: 'en' | 'es') =>
  count.toLocaleString(locale === 'es' ? 'es-CO' : 'en');

type PluralKey = {
  [K in keyof Labels]: K extends `${infer Base}One` ? Base : never;
}[keyof Labels];

/** The singular or plural text of `key` for `count`, with `{count}` filled in. */
export function plural(labels: Labels, locale: 'en' | 'es', key: PluralKey, count: number) {
  const form = new Intl.PluralRules(locale).select(count) === 'one' ? 'One' : 'Other';
  return fill(labels[`${key}${form}`], { count: formatCount(count, locale) });
}

const TYPE_ISSUES: Partial<Record<FieldType, keyof Labels>> = {
  number: 'issueTypeNumber',
  integer: 'issueTypeInteger',
  boolean: 'issueTypeBoolean',
  date: 'issueTypeDate',
  email: 'issueTypeEmail',
};

function issueKey(code: IssueCode, { type, length }: IssueParams): keyof Labels {
  switch (code) {
    case 'type':
      return TYPE_ISSUES[type ?? 'text'] ?? 'issueTypeOther';
    case 'min':
      return length ? 'issueMinLength' : 'issueMin';
    case 'max':
      return length ? 'issueMaxLength' : 'issueMax';
    case 'required':
      return 'issueRequired';
    case 'pattern':
      return 'issuePattern';
    case 'option':
      return 'issueOption';
    case 'unique':
      return 'issueUnique';
    default:
      return 'issueCustom';
  }
}

/** Issue messages taken from `labels`; the text of an application's `validate` passes through. */
export const issueMessages =
  (labels: Labels): MessageProvider =>
  (code, params) => {
    if (code === 'custom' && params.detail) return params.detail;
    const { field, min, max } = params;
    return fill(labels[issueKey(code, params)], { field, min, max });
  };

const ERROR_LABELS: Record<ErrorCode, keyof Labels> = {
  UNSUPPORTED_FILE: 'errorUnsupportedFile',
  UNSUPPORTED_BROWSER: 'errorUnsupportedBrowser',
  FILE_TOO_LARGE: 'errorFileTooLarge',
  TOO_MANY_ROWS: 'errorTooManyRows',
  EMPTY_FILE: 'errorEmptyFile',
  CORRUPT_FILE: 'errorCorruptFile',
  ENCRYPTED_FILE: 'errorEncryptedFile',
  SUBMIT_FAILED: 'errorSubmitFailed',
};

export const errorText = (labels: Labels, code: ErrorCode) => labels[ERROR_LABELS[code]];
