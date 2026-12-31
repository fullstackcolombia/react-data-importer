/**
 * Minimal incremental XML tokenizer (RD-03), enough for OOXML parts: elements, attributes,
 * text, CDATA and the predefined and numeric entities. Namespace prefixes are dropped, DTDs
 * are skipped and never expanded.
 */
import { corrupt, DataImporterError } from '../errors';

export type Attributes = Record<string, string | undefined>;

export interface XmlHandler {
  open?(name: string, attributes: Attributes): void;
  close?(name: string): void;
  text?(value: string): void;
}

export interface XmlTokenizer {
  write(chunk: string): void;
  /** Fails unless the document was complete. */
  end(): void;
}

/** Longest tag or text run accepted; real cells stop at 32 767 characters. */
const MAX_TOKEN = 1024 * 1024;
const TAG = /<[^<>"']*(?:(?:"[^"]*"|'[^']*')[^<>"']*)*>/y;
const ATTRIBUTE = /([^\s=/<]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(value: string): string {
  if (!value.includes('&')) return value;
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (match, body: string) => {
    if (body[0] !== '#') return NAMED[body] ?? match;
    const code = body[1] === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

const normalizeBreaks = (value: string) =>
  value.includes('\r') ? value.replace(/\r\n?/g, '\n') : value;

const localName = (name: string) => name.slice(name.indexOf(':') + 1);

function readAttributes(source: string): Attributes {
  const attributes: Attributes = {};
  ATTRIBUTE.lastIndex = 0;
  for (let found = ATTRIBUTE.exec(source); found; found = ATTRIBUTE.exec(source)) {
    const name = found[1] as string;
    if (name.startsWith('xmlns')) continue;
    attributes[localName(name)] = decodeEntities(found[2] ?? found[3] ?? '');
  }
  return attributes;
}

export function createXmlTokenizer(handler: XmlHandler): XmlTokenizer {
  const stack: string[] = [];
  let rest = '';
  let rootClosed = false;

  const emitText = (value: string) => {
    if (stack.length > 0) handler.text?.(value);
  };
  const closeElement = (name: string) => {
    if (stack.pop() !== name) throw corrupt('the XML tags do not match');
    handler.close?.(name);
    rootClosed = stack.length === 0;
  };
  const element = (tag: string) => {
    if (tag[1] === '/') return closeElement(localName(tag.slice(2, -1).trim()));
    const selfClosing = tag[tag.length - 2] === '/';
    const body = tag.slice(1, selfClosing ? -2 : -1);
    const space = body.search(/\s/);
    const name = localName(space < 0 ? body : body.slice(0, space));
    stack.push(name);
    handler.open?.(name, space < 0 ? {} : readAttributes(body.slice(space)));
    if (selfClosing) closeElement(name);
  };

  /** Consumes the markup starting at `at`; returns its end, or -1 if it is not complete. */
  const markup = (buffer: string, at: number): number => {
    const kind = buffer[at + 1];
    if (kind !== '!' && kind !== '?') {
      TAG.lastIndex = at;
      const tag = TAG.exec(buffer)?.[0];
      if (!tag) return -1;
      element(tag);
      return at + tag.length;
    }
    const cdata = buffer.startsWith('<![CDATA[', at);
    const terminator = cdata
      ? ']]>'
      : buffer.startsWith('<!--', at)
        ? '-->'
        : kind === '?'
          ? '?>'
          : '>';
    const end = buffer.indexOf(terminator, at);
    if (end < 0) return -1;
    if (cdata) emitText(normalizeBreaks(buffer.slice(at + 9, end)));
    return end + terminator.length;
  };

  return {
    write(chunk) {
      const buffer = rest + chunk;
      let position = 0;
      while (position < buffer.length) {
        const start = buffer.indexOf('<', position);
        if (start < 0) break;
        if (start > position) {
          emitText(decodeEntities(normalizeBreaks(buffer.slice(position, start))));
        }
        position = start;
        const end = markup(buffer, start);
        if (end < 0) break;
        position = end;
      }
      rest = buffer.slice(position);
      if (rest.length > MAX_TOKEN) {
        throw new DataImporterError('FILE_TOO_LARGE', 'The file holds an oversized XML value.');
      }
    },
    end() {
      if (!rootClosed || rest.trim() !== '') throw corrupt('the XML is incomplete');
    },
  };
}
