/** Tells the file type from its first bytes, never from its name (RD-03). */
import { readBytes } from './bytes';
import { DataImporterError } from './errors';

export type Container = 'zip' | 'text';

const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0];
/** Binary formats that could otherwise pass as Windows-1252 text. */
const BINARY_SIGNATURES = [
  [0x25, 0x50, 0x44, 0x46], // PDF
  [0x89, 0x50, 0x4e, 0x47], // PNG
  [0xff, 0xd8, 0xff], // JPEG
  [0x1f, 0x8b], // gzip
  [0x52, 0x61, 0x72, 0x21, 0x1a], // RAR
  [0x37, 0x7a, 0xbc, 0xaf], // 7z
];
/** Size of a directory entry in a compound (OLE2) file; names start on this boundary. */
const OLE_ENTRY = 128;

const startsWith = (bytes: Uint8Array, signature: number[]) =>
  signature.every((byte, index) => bytes[index] === byte);

function hasEntry(bytes: Uint8Array, name: string): boolean {
  for (let at = 0; at + name.length * 2 <= bytes.length; at += OLE_ENTRY) {
    let i = 0;
    while (i < name.length && bytes[at + i * 2] === name.charCodeAt(i) && !bytes[at + i * 2 + 1]) {
      i += 1;
    }
    if (i === name.length) return true;
  }
  return false;
}

/** A password protected `.xlsx` is a compound file, like the legacy `.xls`. */
async function rejectCompoundFile(file: Blob): Promise<never> {
  const bytes = await readBytes(file, 0, file.size);
  if (hasEntry(bytes, 'EncryptedPackage')) {
    throw new DataImporterError('ENCRYPTED_FILE', 'The file is password protected.');
  }
  throw new DataImporterError(
    'UNSUPPORTED_FILE',
    'Legacy .xls files are not supported. Save the file as .xlsx or CSV.',
  );
}

export async function detectContainer(file: Blob): Promise<Container> {
  const head = await readBytes(file, 0, 8);
  // Local file header, or the end record of an empty archive.
  if (startsWith(head, [0x50, 0x4b, 0x03, 0x04]) || startsWith(head, [0x50, 0x4b, 0x05, 0x06])) {
    return 'zip';
  }
  if (startsWith(head, OLE_SIGNATURE)) return rejectCompoundFile(file);
  if (BINARY_SIGNATURES.some((signature) => startsWith(head, signature))) {
    throw new DataImporterError('UNSUPPORTED_FILE', 'The file is not a spreadsheet or text.');
  }
  return 'text';
}
