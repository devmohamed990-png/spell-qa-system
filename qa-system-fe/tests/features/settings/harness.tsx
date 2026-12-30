import type { ReactElement, ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useRoutes, type RouteObject } from 'react-router-dom';
import '@/i18n';
import { AuthContext } from '@/app/auth';
import { ToastProvider } from '@/components/ui';
import type { AppUser, Role } from '@/domain/schemas';

export const userWith = (role: Role | 'ADMIN', companyId = 'adwia'): AppUser => ({
  id: 'u-test', name: 'Test User', title: 'QA', username: 'u', active: true, platformAdmin: role === 'ADMIN',
  memberships: role === 'ADMIN' ? [] : [{ companyId, role }],
});

function Routed({ routes }: { routes: RouteObject[] }) {
  return useRoutes(routes);
}

interface Opts { path?: string; mount?: string; user?: AppUser | null }
/** Renders inside router, auth, query client and toast providers. `routes` are mounted at `mount` (default settings). */
export function renderFeature(routes: RouteObject[] | ReactElement, { path = '/c/adwia/settings/general', mount = '/c/:companyId/settings/*', user = userWith('QA_MANAGER') }: Opts = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const el: ReactNode = Array.isArray(routes) ? <Routed routes={routes} /> : routes;
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <AuthContext.Provider value={{ user, signIn: () => {}, signOut: () => {}, loading: false }}>
          <ToastProvider>
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                <Route path={mount} element={el} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AuthContext.Provider>
      </QueryClientProvider>,
    ),
  };
}

export const ok = <T,>(data: T) => ({ data, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() });
