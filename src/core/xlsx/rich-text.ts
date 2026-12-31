/**
 * Text of a shared or inline string (RD-03): every `<t>` run joined, leaving out the phonetic
 * guides (`rPh`) that East Asian workbooks store next to the text.
 */

/** OOXML writes characters XML cannot hold as `_xHHHH_`. */
export function decodeEscapes(value: string): string {
  if (!value.includes('_x')) return value;
  return value.replace(/_x([0-9a-fA-F]{4})_/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
}

export function createRichText() {
  let value = '';
  let inText = false;
  let phonetic = false;
  return {
    reset() {
      value = '';
    },
    open(name: string) {
      if (name === 't') inText = true;
      else if (name === 'rPh') phonetic = true;
    },
    close(name: string) {
      if (name === 't') inText = false;
      else if (name === 'rPh') phonetic = false;
    },
    text(part: string) {
      if (inText && !phonetic) value += part;
    },
    value: () => decodeEscapes(value),
  };
}
