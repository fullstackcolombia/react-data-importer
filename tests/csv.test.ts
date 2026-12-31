import { describe, expect, it } from 'vitest';
import { parseFile } from '../src';

const rows = async (content: BlobPart) => (await parseFile(new Blob([content]))).sheets[0]?.rows;

/** Bytes of a text that only uses characters shared by Latin-1 and Windows-1252. */
const latin1 = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

function utf16(text: string, littleEndian: boolean) {
  const view = new DataView(new ArrayBuffer(text.length * 2 + 2));
  view.setUint16(0, 0xfeff, littleEndian);
  for (let i = 0; i < text.length; i += 1) {
    view.setUint16(2 + i * 2, text.charCodeAt(i), littleEndian);
  }
  return view.buffer;
}

describe('delimited text', () => {
  it('handles quotes, doubled quotes and line breaks inside cells', async () => {
    expect(await rows('a,b\r\n"x, ""y""","line 1\nline 2"\r\n"",12" tube\r\n')).toEqual([
      ['a', 'b'],
      ['x, "y"', 'line 1\nline 2'],
      [null, '12" tube'],
    ]);
  });

  it.each(['\r\n', '\r', '\n'])('splits rows ending in %j', async (eol) => {
    expect(await rows(['a;b', '1;2', '3;4'].join(eol))).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ]);
  });

  it.each([',', ';', '\t', '|'])('detects the delimiter %j', async (delimiter) => {
    const text = `code${delimiter}name\n00123${delimiter}"a,b;c|d"\n`;
    expect(await rows(text)).toEqual([
      ['code', 'name'],
      ['00123', 'a,b;c|d'],
    ]);
  });

  it('is not misled by decimal commas', async () => {
    expect(await rows('precio;iva\n1,5;0,19\n2,5;0,19')).toEqual([
      ['precio', 'iva'],
      ['1,5', '0,19'],
      ['2,5', '0,19'],
    ]);
  });

  it("obeys Excel's sep= line", async () => {
    expect(await rows('sep=|\r\na,b|c\r\n')).toEqual([['a,b', 'c']]);
  });

  it('reads a Spanish Excel file in Windows-1252', async () => {
    const bytes = latin1('Cédula;Año;Señor\r\n00123;2026;Peña\r\n');
    const withSymbols = new Uint8Array([...bytes, 0x80, 0x3b, 0x93, 0x94, 0x3b, 0x96]);
    expect(await rows(withSymbols)).toEqual([
      ['Cédula', 'Año', 'Señor'],
      ['00123', '2026', 'Peña'],
      ['€', '“”', '–'],
    ]);
  });

  it('does not change encoding when the first invalid byte is far into the file', async () => {
    const start = 'ñ;b\n' + 'x;y\n'.repeat(40_000);
    const utf8 = new TextEncoder().encode(start);
    const result = await rows(new Blob([utf8, latin1('é;z\n')]));
    // The whole file is Windows-1252, so the UTF-8 header is read as its two bytes.
    expect(result?.[0]).toEqual(['Ã±', 'b']);
    expect(result?.at(-1)).toEqual(['é', 'z']);
  });

  it('keeps a multi-byte character split between chunks', async () => {
    // After the 'b;' prefix, 'ñ' starts on the last byte of the first chunk.
    const value = 'a'.repeat(65_533) + 'ñ€';
    expect(await rows('b;' + value)).toEqual([['b', value]]);
  });

  it('keeps quotes and CRLF split between chunks', async () => {
    const first = `"${'a'.repeat(65_533)}"""`;
    const second = 'b'.repeat(65_536 - 3);
    expect(await rows(`${first}\r\n${second}\r\nc`)).toEqual([
      [first.slice(1, -3) + '"'],
      [second],
      ['c'],
    ]);
  });

  it('reads UTF-8 with BOM and UTF-16 in both byte orders', async () => {
    const expected = [
      ['ñandú', 'b'],
      ['1', '2'],
    ];
    const text = 'ñandú\tb\n1\t2\n';
    expect(await rows('\ufeff' + text)).toEqual(expected);
    expect(await rows(utf16(text, true))).toEqual(expected);
    expect(await rows(utf16(text, false))).toEqual(expected);
  });

  it('keeps blank rows between data and drops trailing ones', async () => {
    expect(await rows('a,b\n\nc\n,,,\n\n')).toEqual([
      ['a', 'b'],
      [null, null],
      ['c', null],
    ]);
  });

  it('rejects a quoted value that never closes', async () => {
    await expect(rows('a,b\n"open,1\n2,3')).rejects.toMatchObject({ code: 'CORRUPT_FILE' });
  });
});
