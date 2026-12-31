/** Turns the raw content of a `<c>` element into a value (RD-03). */
import { corrupt } from '../errors';
import type { CellValue } from '../types';
import type { NumberKind } from './number-format';
import { decodeEscapes } from './rich-text';
import { formatIso, formatSerial } from './serial-date';

export interface CellContext {
  strings: string[];
  styles: NumberKind[];
  date1904: boolean;
}

export interface RawCell {
  type: string;
  style: number;
  /** Content of `<v>`, which for formulas is the last calculated result. */
  value: string | null;
  /** Text of an inline string. */
  inline: string;
}

/** Google Sheets writes failed formulas as text (`t="str"`) instead of using the error type. */
const FORMULA_ERROR = /^#(DIV\/0!|N\/A|NAME\?|NULL!|NUM!|REF!|VALUE!|SPILL!|CALC!|ERROR!)$/;

function numberValue(raw: RawCell, value: string, context: CellContext): CellValue {
  const number = Number(value);
  if (!Number.isFinite(number)) throw corrupt('a numeric cell is not a number');
  const kind = context.styles[raw.style];
  if (!kind || kind.type === 'number') return number;
  if (kind.type === 'zeros') {
    const isCode = Number.isSafeInteger(number) && number >= 0;
    return isCode ? String(number).padStart(kind.width, '0') : number;
  }
  return formatSerial(number, kind.type, context.date1904) ?? number;
}

export function cellValue(raw: RawCell, context: CellContext): CellValue {
  if (raw.type === 'inlineStr') return raw.inline;
  const { value } = raw;
  if (value === null || raw.type === 'e') return null;
  switch (raw.type) {
    case 's': {
      const shared = context.strings[Number(value)];
      if (shared === undefined) throw corrupt('a cell points to a missing string');
      return shared;
    }
    case 'str':
      return FORMULA_ERROR.test(value) ? null : decodeEscapes(value);
    case 'b':
      return value === '1' || value === 'true';
    case 'd':
      return formatIso(value, context.styles[raw.style]?.type);
    default:
      return value === '' ? null : numberValue(raw, value, context);
  }
}
