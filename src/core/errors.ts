/** The only error type raised by the library (RD-01). */

export type ErrorCode =
  | 'UNSUPPORTED_FILE'
  | 'UNSUPPORTED_BROWSER'
  | 'FILE_TOO_LARGE'
  | 'TOO_MANY_ROWS'
  | 'EMPTY_FILE'
  | 'CORRUPT_FILE'
  | 'ENCRYPTED_FILE'
  | 'SUBMIT_FAILED';

/** Branch on `code`, not on the message. */
export class DataImporterError extends Error {
  readonly code: ErrorCode;
  readonly cause?: unknown;

  constructor(code: ErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'DataImporterError';
    this.code = code;
    this.cause = cause;
  }
}

/** Shorthand for a damaged or malformed input. */
export function corrupt(detail: string, cause?: unknown): DataImporterError {
  return new DataImporterError('CORRUPT_FILE', `The file is damaged: ${detail}.`, cause);
}
