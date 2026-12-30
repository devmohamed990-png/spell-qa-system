import { afterEach, describe, expect, it, vi } from 'vitest';
import { authRequest } from '@/data/api';

afterEach(() => vi.unstubAllGlobals());

describe('API_UNAVAILABLE', () => {
  it('an HTML answer to an /api call (static host serving index.html) is reported as API_UNAVAILABLE', async () => {
    vi.stubGlobal('fetch', async () => new Response('<!doctype html><html></html>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
    await expect(authRequest('GET', '/api/license')).rejects.toMatchObject({ code: 'API_UNAVAILABLE', status: 200 });
  });
});
