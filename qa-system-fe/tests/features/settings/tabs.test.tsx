// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AuthContext } from '@/app/auth';
import { ToastProvider } from '@/components/ui';
import { adwia } from '../../domain/fixtures';
import { userWith } from './harness';

vi.mock('@/data/hooks', () => ({
  useCompany: () => ({ data: adwia, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() }),
  useSaveCompany: () => ({ mutateAsync: () => Promise.resolve(adwia), isPending: false }),
  usePlatform: () => ({ data: { revision: 1, companies: [], users: [] }, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() }),
  useAdminUsers: () => ({ data: [], isPending: false, isError: false, error: null, refetch: () => Promise.resolve() }),
  useUserDirectory: () => ({ data: [], isPending: false, isError: false, error: null }),
  useUpdateMemberships: () => ({ mutateAsync: () => Promise.resolve({}), isPending: false }),
}));

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname}</p>;
}

describe('settings tabs use absolute links', () => {
  it('clicking a tab on /settings/forms never repeats a segment', async () => {
    const { routes } = await import('@/features/settings/routes');
    const { useRoutes } = await import('react-router-dom');
    const Routed = () => useRoutes(routes);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthContext.Provider value={{ user: userWith('QA_MANAGER'), signIn: () => undefined, signOut: () => undefined, loading: false }}>
          <ToastProvider>
            <MemoryRouter initialEntries={['/c/adwia/settings/forms']}>
              <Where />
              <Routes>
                <Route path="/c/:companyId/settings/*" element={<Routed />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    const nav = await screen.findByRole('navigation', { name: 'Settings' });
    const link = (name: RegExp) => Array.from(nav.querySelectorAll('a')).find((a) => name.test(a.textContent ?? ''))!;
    fireEvent.click(link(/Forms/));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/c\/adwia\/settings\/forms$/);
    fireEvent.click(link(/Users|Members/));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/c\/adwia\/settings\/users$/);
    expect(link(/Forms/)).toHaveAttribute('href', '/c/adwia/settings/forms');
  });
});
