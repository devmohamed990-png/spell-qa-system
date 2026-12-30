// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AuthContext } from '@/app/auth';
import { ToastProvider } from '@/components/ui';
import { DomainError } from '@/data/errors';
import type { AppUser } from '@/domain/schemas';
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { TopBar } from '@/app/TopBar';
import { BreadcrumbProvider } from '@/app/layout';
import { ThemeProvider } from '@/app/theme';

const demo = vi.hoisted(() => ({ info: { demo: false } as { demo: boolean; username?: string; password?: string } }));
vi.mock('@/data/hooks', () => ({
  useChangePassword: () => ({ isPending: false, mutateAsync: () => Promise.resolve() }),
  useDemo: () => ({ data: demo.info, isError: false, isPending: false }),
}));

const user = (username: string): AppUser => ({ id: username, username, name: username === 'demo' ? 'Demo User' : 'Real User', title: '', platformAdmin: false, active: true, memberships: [{ companyId: 'nova-labs', role: 'QA_MANAGER' }] });

function wrap(ui: React.ReactNode, u: AppUser | null = null) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={{ user: u, signIn: () => undefined, signOut: () => undefined, loading: false }}>
        <ThemeProvider>
          <ToastProvider>
            <BreadcrumbProvider>
              <MemoryRouter initialEntries={['/c/nova-labs/x']}>
                <Routes>
                  <Route path="/c/:companyId/*" element={ui} />
                  <Route path="*" element={ui} />
                </Routes>
              </MemoryRouter>
            </BreadcrumbProvider>
          </ToastProvider>
        </ThemeProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  demo.info = { demo: false };
});

describe('D-34: demo mode on the login page', () => {
  it('the demo card is hidden when not in demo mode', async () => {
    wrap(<LoginPage />);
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(screen.queryByTestId('demo-card')).toBeNull();
  });

  it('shows the credentials in demo mode and Fill in fills both fields', async () => {
    demo.info = { demo: true, username: 'demo', password: 'Demo#Pass-2026' };
    wrap(<LoginPage />);
    const card = await screen.findByTestId('demo-card');
    expect(card).toHaveTextContent('Try the demo');
    expect(card).toHaveTextContent('Demo#Pass-2026');
    expect(card).toHaveTextContent('resets on every restart');
    fireEvent.click(screen.getByRole('button', { name: 'Fill in' }));
    expect(screen.getByLabelText(/^Username/)).toHaveValue('demo');
    expect(screen.getByLabelText(/^Password/)).toHaveValue('Demo#Pass-2026');
  });
});

describe('demo account restrictions', () => {
  const topbar = (u: AppUser) => wrap(<TopBar companyId="nova-labs" rootLabel="Nova" rootTo="/c/nova-labs" collapsed={false} onToggleCollapse={() => undefined} onOpenMobile={() => undefined} onOpenPalette={() => undefined} />, u);

  it('hides "Change password" in the user menu for demo only', async () => {
    const first = topbar(user('demo'));
    fireEvent.click(screen.getByRole('button', { name: 'User menu' }));
    expect((await screen.findAllByText('Sign out')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Change password')).toBeNull();
    first.unmount();
    topbar(user('nadia'));
    fireEvent.click(screen.getByRole('button', { name: 'User menu' }));
    expect(await screen.findByText('Change password')).toBeInTheDocument();
  });

  it('the change-password page explains that the demo password cannot be changed', () => {
    wrap(<ChangePasswordPage />, user('demo'));
    expect(screen.getByTestId('demo-no-change')).toHaveTextContent("The demo account's password cannot be changed");
    expect(screen.queryByLabelText(/^Current password/)).toBeNull();
  });

  it('shows a Demo badge next to the lockup in demo mode', async () => {
    demo.info = { demo: true, username: 'demo', password: 'x' };
    topbar(user('nadia'));
    expect(await screen.findByTestId('demo-badge')).toHaveTextContent('Demo');
  });

  it('DEMO_ACCOUNT has a translated message', async () => {
    const { default: i18n } = await import('@/i18n');
    expect(i18n.exists('errors.DEMO_ACCOUNT')).toBe(true);
    const e = new DomainError('DEMO_ACCOUNT', 403, 'x');
    expect(i18n.t('errors.' + e.code)).toMatch(/demo account/i);
  });
});
