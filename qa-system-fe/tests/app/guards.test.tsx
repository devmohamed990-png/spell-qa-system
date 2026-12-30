// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AuthContext, AuthProvider, RequireAuth, safeNext, startPath, type AuthValue } from '@/app/auth';
import type { AppUser } from '@/domain/schemas';

const hooks = vi.hoisted(() => ({ me: null as unknown, loading: false }));
vi.mock('@/data/hooks', () => ({
  useMe: () => ({ data: hooks.me, isPending: hooks.loading }),
  useLogin: () => ({ mutateAsync: vi.fn() }),
  useLogout: () => ({ mutateAsync: vi.fn() }),
}));

const user: AppUser = { id: 'u1', username: 'nadia', name: 'Nadia', title: 'QA', platformAdmin: false, active: true, memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }] };

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
function App({ value, at }: { value: AuthValue; at: string }) {
  return (
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="/login" element={<Where />} />
          <Route path="/change-password" element={<Where />} />
          <Route path="/c/:companyId/*" element={<RequireAuth><p>secret page</p></RequireAuth>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}
const ctx = (over: Partial<AuthValue>): AuthValue => ({ user: null, signIn: vi.fn(), signOut: vi.fn(), loading: false, ...over });

describe('QA-30: no session goes to /login with the intended url', () => {
  it('redirects to /login?next=<url>', () => {
    render(<App value={ctx({})} at="/c/adwia/consignments?x=1" />);
    expect(screen.getByTestId('where')).toHaveTextContent('/login?next=%2Fc%2Fadwia%2Fconsignments%3Fx%3D1');
  });
  it('shows the page for a signed-in user', () => {
    render(<App value={ctx({ user })} at="/c/adwia" />);
    expect(screen.getByText('secret page')).toBeInTheDocument();
  });
  it('waits while the session is being checked (no redirect flash)', () => {
    render(<App value={ctx({ loading: true })} at="/c/adwia" />);
    expect(screen.queryByTestId('where')).toBeNull();
    expect(screen.queryByText('secret page')).toBeNull();
  });
});

describe('QA-33: mustChangePassword guard', () => {
  it('sends every route to /change-password and keeps the url as next', () => {
    render(<App value={ctx({ user, mustChangePassword: true })} at="/c/adwia/suppliers" />);
    expect(screen.getByTestId('where')).toHaveTextContent('/change-password?next=%2Fc%2Fadwia%2Fsuppliers');
  });
});

describe('AuthProvider reads the session from useMe', () => {
  it('exposes user and mustChangePassword', () => {
    hooks.me = { user, mustChangePassword: true };
    hooks.loading = false;
    function Probe() {
      const l = useLocation();
      return <p data-testid="probe">{l.pathname}</p>;
    }
    render(
      <MemoryRouter initialEntries={['/c/adwia']}>
        <AuthProvider>
          <Routes>
            <Route path="/c/:companyId" element={<RequireAuth><p>secret page</p></RequireAuth>} />
            <Route path="/change-password" element={<Probe />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent('/change-password');
  });
});

describe('helpers', () => {
  it('safeNext accepts only same-site paths and never the auth pages', () => {
    expect(safeNext('/c/adwia')).toBe('/c/adwia');
    expect(safeNext('//evil.example')).toBeNull();
    expect(safeNext('https://evil.example')).toBeNull();
    expect(safeNext('/login')).toBeNull();
    expect(safeNext('/change-password')).toBeNull();
    expect(safeNext(null)).toBeNull();
  });
  it('startPath picks the only company, otherwise the picker', () => {
    expect(startPath(user)).toBe('/c/adwia');
    expect(startPath({ ...user, platformAdmin: true })).toBe('/select-company');
    expect(startPath({ ...user, memberships: [] })).toBe('/select-company');
  });
});
