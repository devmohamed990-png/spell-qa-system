import type { IncomingMessage, ServerResponse } from 'node:http';

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export interface Result {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

export async function readBody(req: IncomingMessage, maxBytes: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > maxBytes) throw new HttpError(413, 'VALIDATION_FAILED', 'Body too large');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'VALIDATION_FAILED', 'Body is not valid JSON');
  }
}

export function send(res: ServerResponse, status: number, type: string, body: unknown, headers?: Record<string, string>) {
  const text = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', `${type}; charset=utf-8`);
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers ?? {})) res.setHeader(k, v);
  res.end(text);
}

/** Problem+json for any error. Never echoes request bodies. */
export function sendError(res: ServerResponse, err: unknown) {
  if (err instanceof HttpError) {
    send(res, err.status, 'application/problem+json', { type: 'about:blank', title: err.message, status: err.status, code: err.code, ...err.extra });
  } else {
    send(res, 500, 'application/problem+json', { type: 'about:blank', title: 'Internal error', status: 500, code: 'INTERNAL', detail: String((err as Error)?.message) });
  }
}
