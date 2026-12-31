/**
 * Text encoding of delimited files (RD-02). The whole file is checked before decoding so the
 * encoding can never change halfway through.
 */
import { blobChunks, readBytes } from '../bytes';
import type { Task } from '../task';

export type Encoding = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252';

/** Windows-1252 code points of bytes 0x80–0x9F; some runtimes decode them as Latin-1. */
const HIGH_1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

export async function detectEncoding(file: Blob, task: Task): Promise<Encoding> {
  const [first, second] = await readBytes(file, 0, 2);
  if (first === 0xff && second === 0xfe) return 'utf-16le';
  if (first === 0xfe && second === 0xff) return 'utf-16be';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    for await (const chunk of blobChunks(file)) {
      decoder.decode(chunk, { stream: true });
      await task.checkpoint();
    }
    decoder.decode();
  } catch (error) {
    if (error instanceof TypeError) return 'windows-1252';
    throw error;
  }
  return 'utf-8';
}

/** Decodes the file chunk by chunk; multi-byte characters are never split and BOMs are removed. */
export async function* decodeChunks(file: Blob, encoding: Encoding): AsyncGenerator<string> {
  const decoder = new TextDecoder(encoding);
  for await (const chunk of blobChunks(file)) {
    const text = decoder.decode(chunk, { stream: true });
    yield encoding === 'windows-1252'
      ? text.replace(/[\u0080-\u009f]/g, (char) => HIGH_1252[char.charCodeAt(0) - 0x80] as string)
      : text;
  }
  const rest = decoder.decode();
  if (rest) yield rest;
}
