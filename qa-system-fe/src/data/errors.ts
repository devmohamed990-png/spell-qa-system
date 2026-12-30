/** Problem+json errors from the file store (and network failures) as one type. UI maps `code` to `errors.<code>` texts. */
export class DomainError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;
  constructor(code: string, status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const isDomainError = (e: unknown): e is DomainError => e instanceof DomainError;
export const isStale = (e: unknown): boolean => isDomainError(e) && e.code === 'STALE_REVISION';
