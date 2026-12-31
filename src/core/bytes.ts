/** Chunked access to a `Blob`, so no read is larger than one processing step. */

export const CHUNK_SIZE = 64 * 1024;

export async function readBytes(blob: Blob, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

export async function* blobChunks(blob: Blob): AsyncGenerator<Uint8Array> {
  for (let start = 0; start < blob.size; start += CHUNK_SIZE) {
    yield await readBytes(blob, start, start + CHUNK_SIZE);
  }
}
