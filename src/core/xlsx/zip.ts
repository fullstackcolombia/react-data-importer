/**
 * Minimal ZIP reader (RD-03): central directory, `stored` and `deflate` entries. Sizes come
 * from the central directory, which also covers entries written with data descriptors.
 * ZIP64 is rejected: a spreadsheet within the size limits never needs it.
 */
import { blobChunks, CHUNK_SIZE, readBytes } from '../bytes';
import { corrupt, DataImporterError } from '../errors';

/** Cap on the bytes actually inflated, whatever the archive declares (ZIP bombs). */
export const MAX_INFLATED_BYTES = 200 * 1024 * 1024;

const END_SIGNATURE = 0x06054b50;
const END_SIZE = 22;
const ENTRY_SIGNATURE = 0x02014b50;
const ENTRY_SIZE = 46;
const LOCAL_SIGNATURE = 0x04034b50;
const LOCAL_SIZE = 30;

export interface ZipEntry {
  method: number;
  flags: number;
  compressedSize: number;
  /** As declared by the archive: good for progress, never for limits. */
  declaredSize: number;
  offset: number;
}

export interface ZipArchive {
  /** Names are matched ignoring case, as Office does. */
  find(name: string): ZipEntry | undefined;
  chunks(entry: ZipEntry): AsyncGenerator<Uint8Array>;
}

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

async function findDirectory(file: Blob): Promise<{ offset: number; size: number }> {
  const tail = await readBytes(file, Math.max(0, file.size - END_SIZE - 0xffff), file.size);
  const view = viewOf(tail);
  for (let at = tail.length - END_SIZE; at >= 0; at -= 1) {
    if (view.getUint32(at, true) !== END_SIGNATURE) continue;
    const size = view.getUint32(at + 12, true);
    const offset = view.getUint32(at + 16, true);
    if (view.getUint16(at + 10, true) === 0xffff || offset === 0xffffffff) {
      throw corrupt('ZIP64 archives are not supported');
    }
    if (offset + size > file.size) break;
    return { offset, size };
  }
  throw corrupt('the archive directory is missing');
}

async function readEntries(file: Blob): Promise<Map<string, ZipEntry>> {
  const { offset, size } = await findDirectory(file);
  const bytes = await readBytes(file, offset, offset + size);
  const view = viewOf(bytes);
  const entries = new Map<string, ZipEntry>();
  const decoder = new TextDecoder();
  let at = 0;
  while (at + ENTRY_SIZE <= bytes.length) {
    if (view.getUint32(at, true) !== ENTRY_SIGNATURE) throw corrupt('bad archive directory');
    const nameLength = view.getUint16(at + 28, true);
    const name = decoder.decode(bytes.subarray(at + ENTRY_SIZE, at + ENTRY_SIZE + nameLength));
    entries.set(name.toLowerCase(), {
      flags: view.getUint16(at + 8, true),
      method: view.getUint16(at + 10, true),
      compressedSize: view.getUint32(at + 20, true),
      declaredSize: view.getUint32(at + 24, true),
      offset: view.getUint32(at + 42, true),
    });
    at += ENTRY_SIZE + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

/** The compressed bytes of an entry, located through its local header. */
async function entryData(file: Blob, entry: ZipEntry): Promise<Blob> {
  const header = await readBytes(file, entry.offset, entry.offset + LOCAL_SIZE);
  if (header.length < LOCAL_SIZE || viewOf(header).getUint32(0, true) !== LOCAL_SIGNATURE) {
    throw corrupt('bad entry header');
  }
  const view = viewOf(header);
  const start = entry.offset + LOCAL_SIZE + view.getUint16(26, true) + view.getUint16(28, true);
  if (start + entry.compressedSize > file.size) throw corrupt('an entry is truncated');
  return file.slice(start, start + entry.compressedSize);
}

function createInflater(): DecompressionStream {
  try {
    return new DecompressionStream('deflate-raw');
  } catch (error) {
    throw new DataImporterError(
      'UNSUPPORTED_BROWSER',
      'This browser cannot open Excel files. Update it or use a CSV file.',
      error,
    );
  }
}

async function* inflate(data: Blob): AsyncGenerator<Uint8Array> {
  const inflater = createInflater();
  const reader = data.stream().pipeThrough(inflater).getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read().catch((error: unknown) => {
        throw corrupt('the compressed data is invalid', error);
      });
      if (done) return;
      for (let at = 0; at < value.length; at += CHUNK_SIZE) {
        yield value.subarray(at, at + CHUNK_SIZE);
      }
    }
  } finally {
    // Stops decompression when the consumer leaves early; a failed stream has nothing to stop.
    await reader.cancel().catch(() => undefined);
  }
}

export async function openZip(file: Blob, maxBytes = MAX_INFLATED_BYTES): Promise<ZipArchive> {
  const entries = await readEntries(file);
  let inflated = 0;
  return {
    find: (name) => entries.get(name.toLowerCase()),
    async *chunks(entry) {
      if (entry.flags & 1) {
        throw new DataImporterError('ENCRYPTED_FILE', 'The file is password protected.');
      }
      if (entry.method !== 0 && entry.method !== 8) throw corrupt('unknown compression method');
      const data = await entryData(file, entry);
      for await (const chunk of entry.method === 0 ? blobChunks(data) : inflate(data)) {
        inflated += chunk.length;
        if (inflated > maxBytes) {
          throw new DataImporterError('FILE_TOO_LARGE', 'The file expands to too much data.');
        }
        yield chunk;
      }
    },
  };
}
