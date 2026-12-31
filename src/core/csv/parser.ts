/**
 * Incremental RFC 4180 parser (RD-02): quoted values, doubled quotes, line breaks inside cells
 * and CRLF, CR or LF endings. A quote in the middle of a value is kept as text.
 */
import { corrupt, DataImporterError } from '../errors';
import { MAX_COLUMNS } from '../sheet-builder';

export interface CsvParser {
  write(text: string): void;
  end(): void;
}

/** A single value longer than this is not tabular data. */
const MAX_FIELD = 1024 * 1024;

export function createCsvParser(delimiter: string, onRow: (row: string[]) => void): CsvParser {
  const special = new RegExp(`["\\r\\n${delimiter.replace(/[\\\]^-]/, '\\$&')}]`, 'g');
  let row: string[] = [];
  let field = '';
  let quoted = false;
  /** A quote was seen inside a quoted value; the next character decides what it meant. */
  let quoteSeen = false;
  let skipLineFeed = false;
  let fieldStarted = false;

  const append = (text: string) => {
    field += text;
    fieldStarted = true;
    if (field.length > MAX_FIELD) {
      throw new DataImporterError('FILE_TOO_LARGE', 'A cell of the file is too long.');
    }
  };
  const endField = () => {
    row.push(field);
    field = '';
    fieldStarted = false;
    if (row.length > MAX_COLUMNS) {
      throw new DataImporterError('FILE_TOO_LARGE', 'The file has too many columns.');
    }
  };
  const endRow = () => {
    endField();
    onRow(row);
    row = [];
  };

  /** Consumes quoted text from `from`; returns where to continue. */
  const readQuoted = (text: string, from: number): number => {
    if (quoteSeen) {
      quoteSeen = false;
      if (text[from] !== '"') {
        quoted = false;
        return from;
      }
      append('"');
      return from + 1;
    }
    const quote = text.indexOf('"', from);
    append(text.slice(from, quote < 0 ? text.length : quote));
    if (quote < 0) return text.length;
    quoteSeen = true;
    return quote + 1;
  };

  const readPlain = (text: string, from: number): number => {
    special.lastIndex = from;
    const at = special.exec(text)?.index ?? text.length;
    if (at > from) append(text.slice(from, at));
    const char = text[at];
    if (char === undefined) return at;
    if (char === '"') {
      if (fieldStarted) append(char);
      else quoted = fieldStarted = true;
    } else if (char === delimiter) {
      endField();
    } else {
      endRow();
      skipLineFeed = char === '\r';
    }
    return at + 1;
  };

  return {
    write(text) {
      let position = 0;
      while (position < text.length) {
        if (skipLineFeed) {
          skipLineFeed = false;
          if (text[position] === '\n') {
            position += 1;
            continue;
          }
        }
        position = quoted ? readQuoted(text, position) : readPlain(text, position);
      }
    },
    end() {
      if (quoted && !quoteSeen) throw corrupt('a quoted value is never closed');
      if (fieldStarted || row.length > 0) endRow();
    },
  };
}
