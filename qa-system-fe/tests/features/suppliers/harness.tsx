import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import '@/i18n';
import { AuthContext } from '@/app/auth';
import { ToastProvider } from '@/components/ui';
import type { AppUser, Company, Consignment, PerformanceEvaluation, Role, Supplier } from '@/domain/schemas';
import { adwia, adwiaConsignments, adwiaSuppliers } from '../../domain/fixtures';

/** Mutable data the mocked `@/data/hooks` return. Tests replace fields before rendering. */
export const state: { company: Company; consignments: Consignment[]; suppliers: Supplier[]; evaluations: PerformanceEvaluation[]; save: ReturnType<typeof vi.fn> } = {
  company: adwia,
  consignments: adwiaConsignments,
  suppliers: adwiaSuppliers,
  evaluations: [],
  save: vi.fn(async (s: Supplier) => s),
};

const query = <T,>(data: T) => ({ data, isPending: false, isError: false, error: null, refetch: vi.fn() });
export const hooksMock = {
  useCompany: () => query(state.company),
  useConsignments: () => query(state.consignments),
  useSuppliers: () => query(state.suppliers),
  useEvaluations: () => query(state.evaluations),
  useSaveSupplier: () => ({ mutateAsync: state.save, isPending: false }),
};
export const collectionMock = { useItemsMutation: () => ({ mutateAsync: vi.fn(), isPending: false }) };

export const userWith = (role: Role): AppUser => ({ id: 'u', name: 'Test User', title: 't', username: 'u', active: true, platformAdmin: false, memberships: [{ companyId: 'adwia', role }] });

export function renderAt(ui: ReactElement, opts: { path?: string; route?: string; role?: Role } = {}) {
  const { path = '/c/adwia', route = '/c/:companyId', role = 'QA_MANAGER' } = opts;
  return render(
    <AuthContext.Provider value={{ user: userWith(role), signIn: () => {}, signOut: () => {}, loading: false }}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <Routes>
            <Route path={route} element={ui} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}
