/**
 * ZIP container without compression (RD-08). Enough for the two files the user downloads, and
 * it needs neither dependencies nor `CompressionStream`.
 */

export interface ZipPart {
  name: string;
  content: string;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = (CRC_TABLE[(crc ^ (bytes[i] as number)) & 0xff] as number) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Little-endian record; each field is `[offset, size in bytes, value]`. */
function record(size: number, fields: [number, 2 | 4, number][]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  for (const [offset, width, value] of fields) {
    if (width === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
  }
  return bytes;
}

const VERSION = 20;
/** Names are UTF-8. */
const FLAGS = 0x0800;
/** 1 January 1980, the first date the format can express. */
const DOS_DATE = 0x21;

export function writeZip(parts: ZipPart[], type: string): Blob {
  const encoder = new TextEncoder();
  const body: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const part of parts) {
    const name = encoder.encode(part.name);
    const data = encoder.encode(part.content);
    const crc = crc32(data);
    const local = record(30, [
      [0, 4, 0x04034b50],
      [4, 2, VERSION],
      [6, 2, FLAGS],
      [12, 2, DOS_DATE],
      [14, 4, crc],
      [18, 4, data.length],
      [22, 4, data.length],
      [26, 2, name.length],
    ]);
    const entry = record(46, [
      [0, 4, 0x02014b50],
      [4, 2, VERSION],
      [6, 2, VERSION],
      [8, 2, FLAGS],
      [14, 2, DOS_DATE],
      [16, 4, crc],
      [20, 4, data.length],
      [24, 4, data.length],
      [28, 2, name.length],
      [42, 4, offset],
    ]);
    body.push(local, name, data);
    directory.push(entry, name);
    offset += local.length + name.length + data.length;
    directorySize += entry.length + name.length;
  }

  const end = record(22, [
    [0, 4, 0x06054b50],
    [8, 2, parts.length],
    [10, 2, parts.length],
    [12, 4, directorySize],
    [16, 4, offset],
  ]);
  return new Blob([...body, ...directory, end], { type });
}
