// @vitest-environment jsdom
import fs from 'node:fs';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/data/queryClient';
import { useAdminUsers, useChangePassword, useConsignments, useCreateUser, useLogin, useLogout, useMe, usePlatform } from '@/data/hooks';
import { ADMIN_PASSWORD, startStore, type TestServer } from '../server/helpers';

let s: TestServer;
let cookie = ''; // a tiny cookie jar: the stubbed fetch stores Set-Cookie and replays it
const realFetch = globalThis.fetch;
beforeAll(async () => {
  s = await startStore();
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const headers = { ...(init?.headers as Record<string, string>), ...(cookie ? { Cookie: cookie } : {}) };
    const res = await realFetch(s.url + input, { ...init, headers });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.startsWith('qa_session=;') ? '' : set.split(';')[0]!;
    return res;
  });
});
afterAll(async () => { vi.unstubAllGlobals(); await s.close(); fs.rmSync(s.dir, { recursive: true, force: true }); });

const wrapper = (qc = createQueryClient()) => ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

describe('QA-30 / D-18: auth hooks', () => {
  it('useMe is null without a session, useLogin sets it, a 401 anywhere signs the UI out, useLogout clears the cache', async () => {
    const qc = createQueryClient();
    const { result } = renderHook(() => ({ me: useMe(), login: useLogin(), logout: useLogout(), platform: usePlatform(), users: useAdminUsers() }), { wrapper: wrapper(qc) });
    await waitFor(() => expect(result.current.me.data).toBeNull());
    await waitFor(() => expect(result.current.platform.isError).toBe(true));
    expect(result.current.platform.error).toMatchObject({ code: 'UNAUTHENTICATED', status: 401 });

    await expect(result.current.login.mutateAsync({ username: 'admin', password: 'Wrong@Pass1' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', status: 401 });
    expect(result.current.me.data).toBeNull();

    await act(async () => { await result.current.login.mutateAsync({ username: 'admin', password: ADMIN_PASSWORD }); });
    await waitFor(() => expect(result.current.me.data?.user.username).toBe('admin'));
    expect(result.current.me.data?.mustChangePassword).toBe(false);
    await waitFor(() => expect(result.current.users.data?.length).toBe(5));
    expect(JSON.stringify(result.current.users.data)).not.toMatch(/passwordHash/);

    // the server drops the session behind the client's back: the next call returns 401 and me becomes null
    cookie = 'qa_session=' + '0'.repeat(64);
    await act(async () => { await qc.invalidateQueries({ queryKey: ['admin', 'users'] }); });
    await waitFor(() => expect(result.current.me.data).toBeNull());

    cookie = '';
    await act(async () => { await result.current.login.mutateAsync({ username: 'admin', password: ADMIN_PASSWORD }); });
    await act(async () => { await result.current.logout.mutateAsync(); });
    expect(cookie).toBe('');
    expect(qc.getQueryData(['admin', 'users'])).toBeUndefined();
    await waitFor(() => expect(result.current.me.data).toBeNull());
  });

  it('QA-33: a 403 PASSWORD_CHANGE_REQUIRED refetches me; useChangePassword clears the flag; useCreateUser refreshes the user list', async () => {
    const qc = createQueryClient();
    const { result } = renderHook(() => ({ me: useMe(), login: useLogin(), cons: useConsignments('adwia'), users: useAdminUsers(), create: useCreateUser(), change: useChangePassword() }), { wrapper: wrapper(qc) });
    await act(async () => { await result.current.login.mutateAsync({ username: 'admin', password: ADMIN_PASSWORD }); });
    await waitFor(() => expect(result.current.users.data).toBeDefined());
    await act(async () => {
      await result.current.create.mutateAsync({ name: 'Hook User', title: 'QA', username: 'hook.user', password: 'Temp@Pass1234', platformAdmin: false, memberships: [{ companyId: 'adwia', role: 'VIEWER' }] });
    });
    await waitFor(() => expect(result.current.users.data?.some((u) => u.username === 'hook.user')).toBe(true));

    const user = createQueryClient();
    const h = renderHook(() => ({ me: useMe(), login: useLogin(), cons: useConsignments('adwia'), change: useChangePassword() }), { wrapper: wrapper(user) });
    await act(async () => { await h.result.current.login.mutateAsync({ username: 'hook.user', password: 'Temp@Pass1234' }); });
    await waitFor(() => expect(h.result.current.me.data?.mustChangePassword).toBe(true));
    await waitFor(() => expect(h.result.current.cons.error).toMatchObject({ code: 'PASSWORD_CHANGE_REQUIRED', status: 403 }));
    await act(async () => { await h.result.current.change.mutateAsync({ currentPassword: 'Temp@Pass1234', newPassword: 'Final@Pass5678' }); });
    await waitFor(() => expect(h.result.current.me.data?.mustChangePassword).toBe(false));
  });
});
