import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { AuthContext } from '@/app/auth';
import { CompanyContext } from '@/app/company';
import { ToastProvider } from '@/components/ui';
import type { AppUser, Company, Role } from '@/domain/schemas';

export const userOf = (role: Role, id = 'u-' + role.toLowerCase()): AppUser => ({
  id, name: `Test ${role}`, title: 't', username: 'u', active: true, platformAdmin: false, memberships: [{ companyId: 'adwia', role }],
});

export const query = <T,>(data: T) => ({ data, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() });
export const mutation = (fn: (v: never) => unknown = () => ({})) => ({ mutateAsync: async (v: never) => fn(v), mutate: () => {}, isPending: false });

/** Renders `ui` at `url` inside `/c/:companyId/<routePath>` with auth, company, query and toast providers. */
export function renderAt(ui: ReactElement, opts: { company: Company; user: AppUser; url: string; routePath: string }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider value={{ user: opts.user, signIn: () => {}, signOut: () => {}, loading: false }}>
        <CompanyContext.Provider value={opts.company}>
          <ToastProvider>
            <MemoryRouter initialEntries={[opts.url]}>
              <Routes>
                <Route path={`/c/:companyId/${opts.routePath}`} element={ui} />
                <Route path="*" element={<p>elsewhere</p>} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </CompanyContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}
