// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/data/queryClient';
import { useConsignments, useSaveConsignment, useSaveSupplier, useSuppliers, useTemplate, useImportRows } from '@/data/hooks';
import { adminSession, startStore, type TestServer } from '../server/helpers';
import type { Consignment } from '@/domain/schemas';

let s: TestServer;
const realFetch = globalThis.fetch;
beforeAll(async () => {
  s = await startStore();
  const cookie = await adminSession(s.url);
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
    realFetch(input.startsWith('/') ? s.url + input : input, input.startsWith('/') ? { ...init, headers: { ...(init?.headers as Record<string, string>), Cookie: cookie } } : init));
});
afterAll(async () => { vi.unstubAllGlobals(); await s.close(); fs.rmSync(s.dir, { recursive: true, force: true }); });

const wrapper = (qc = createQueryClient()) => ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

describe('QA-23: data hooks write to the JSON files', () => {
  it('reads consignments and the active template', async () => {
    const { result } = renderHook(() => ({ c: useConsignments('adwia'), t: useTemplate('adwia') }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.c.data).toHaveLength(500));
    expect(result.current.t?.criteria).toHaveLength(4);
  });

  it('saving a consignment changes the file on disk', async () => {
    const qc = createQueryClient();
    const { result } = renderHook(() => ({ list: useConsignments('adwia'), save: useSaveConsignment('adwia') }), { wrapper: wrapper(qc) });
    await waitFor(() => expect(result.current.list.data).toBeDefined());
    const lot: Consignment = { ...result.current.list.data![0]!, remarks: 'edited by test' };
    await result.current.save.mutateAsync(lot);
    const onDisk = JSON.parse(fs.readFileSync(path.join(s.dir, 'companies', 'adwia', 'consignments.json'), 'utf8'));
    expect(onDisk.items[0].remarks).toBe('edited by test');
    expect(onDisk.items).toHaveLength(500);
  });

  it('a second client with a stale revision gets 409 STALE_REVISION', async () => {
    const a = createQueryClient();
    const b = createQueryClient();
    const ha = renderHook(() => ({ list: useSuppliers('nova-labs'), save: useSaveSupplier('nova-labs') }), { wrapper: wrapper(a) });
    const hb = renderHook(() => ({ list: useSuppliers('nova-labs'), save: useSaveSupplier('nova-labs') }), { wrapper: wrapper(b) });
    await waitFor(() => expect(ha.result.current.list.data).toBeDefined());
    await waitFor(() => expect(hb.result.current.list.data).toBeDefined());
    await ha.result.current.save.mutateAsync({ ...ha.result.current.list.data![0]!, city: 'First' });
    await expect(hb.result.current.save.mutateAsync({ ...hb.result.current.list.data![1]!, city: 'Second' })).rejects.toMatchObject({ code: 'STALE_REVISION', status: 409 });
    await waitFor(() => expect(hb.result.current.list.data![0]!.city).toBe('First'));
  });

  it('QA-24: importRows adds suppliers then consignments and skips duplicate QC numbers', async () => {
    const qc = createQueryClient();
    const { result } = renderHook(() => ({ list: useConsignments('nova-labs'), imp: useImportRows('nova-labs') }), { wrapper: wrapper(qc) });
    await waitFor(() => expect(result.current.list.data).toBeDefined());
    const base = result.current.list.data![0]!;
    const out = await result.current.imp.mutateAsync({
      suppliers: [{ id: 'sup-new', erpCode: null, name: 'New Supplier', street: null, city: null, country: null, inErpMaster: false, active: true }],
      consignments: [{ ...base, id: 'con-new', qcNo: 'NL-900/26' }, { ...base, id: 'con-dup', qcNo: base.qcNo }],
    });
    expect(out).toEqual({ created: 1, suppliersCreated: 1 });
  });
});
