/** Streams one XML part of the package through a handler, yielding between chunks. */
import type { Task } from '../task';
import { createXmlTokenizer, type XmlHandler } from './xml';
import type { ZipArchive, ZipEntry } from './zip';

export async function readPart(
  zip: ZipArchive,
  entry: ZipEntry,
  handler: XmlHandler,
  task: Task,
  onBytes?: (count: number) => void,
): Promise<void> {
  const tokenizer = createXmlTokenizer(handler);
  const decoder = new TextDecoder();
  for await (const chunk of zip.chunks(entry)) {
    tokenizer.write(decoder.decode(chunk, { stream: true }));
    onBytes?.(chunk.length);
    await task.checkpoint();
  }
  tokenizer.write(decoder.decode());
  tokenizer.end();
}
