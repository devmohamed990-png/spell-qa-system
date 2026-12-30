import { DomainError } from './errors';

const BASE = '/api/data';

/** The only place that calls fetch (QA-ADR-002). Data routes live under /api/data. */
export const request = <T>(method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown) => send<T>(method, `${BASE}${path}`, body);

/** Auth and admin routes (/api/auth, /api/admin): same error mapping and session cookie. */
export const authRequest = <T>(method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown) => send<T>(method, path, body);

async function send<T>(method: 'GET' | 'PUT' | 'POST', url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new DomainError('NETWORK', 0, 'The data service is not reachable');
  }
  const text = await res.text();
  // A static host answering /api/* with index.html means the app server is not behind this address.
  if ((res.headers.get('content-type') ?? '').includes('text/html')) {
    throw new DomainError('API_UNAVAILABLE', res.status, 'The app server is not running behind this address (received a web page instead of data)');
  }
  let json: unknown = undefined;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      /* non-JSON response */
    }
  }
  if (!res.ok) {
    const p = (json ?? {}) as { code?: string; title?: string; detail?: string };
    throw new DomainError(p.code ?? (res.status === 404 ? 'NOT_FOUND' : 'UNKNOWN'), res.status, p.detail ?? p.title ?? res.statusText, json);
  }
  if (json === undefined) throw new DomainError('INVALID_RESPONSE', res.status, 'The data service returned no JSON');
  return json as T;
}
