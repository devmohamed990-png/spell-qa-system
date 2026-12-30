// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import '@/i18n';
import { AuthContext, type AuthValue } from '@/app/auth';
import { DomainError } from '@/data/errors';
import { LoginPage, lockMinutes } from '@/features/auth/LoginPage';
import type { AppUser } from '@/domain/schemas';

const user: AppUser = { id: 'u1', username: 'nadia', name: 'Nadia', title: 'QA', platformAdmin: false, active: true, memberships: [] };
function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
// plain function (not vi.fn): vitest would track the rejected promises of a mock and report them as unhandled
const calls: unknown[][] = [];
const queue: unknown[] = [];
let fallback: unknown = null;
const signIn = (...args: unknown[]) => {
  calls.push(args);
  const err = queue.length ? queue.shift() : fallback;
  return err ? Promise.reject(err) : Promise.resolve();
};
const failWith = (e: unknown) => {
  fallback = e;
};
function renderLogin(value: Partial<AuthValue> = {}, at = '/login') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <AuthContext.Provider value={{ user: null, signIn, signOut: () => undefined, loading: false, ...value }}>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/change-password" element={<Where />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
    </QueryClientProvider>,
  );
}
async function submit(name = 'nadia', pw = 'wrong-pass') {
  fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: name } });
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: pw } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

beforeEach(() => {
  localStorage.clear();
  calls.length = 0;
  queue.length = 0;
  fallback = null;
});

describe('QA-30 / QA-31: login error messages', () => {
  it('INVALID_CREDENTIALS gives one message that does not say which field is wrong', async () => {
    failWith(new DomainError('INVALID_CREDENTIALS', 401, 'x'));
    renderLogin();
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('The username or password is not correct.');
    expect(calls[0]).toEqual(['nadia', 'wrong-pass', false]);
  });

  it('ACCOUNT_LOCKED shows the minutes left when the server sends them', async () => {
    failWith(new DomainError('ACCOUNT_LOCKED', 423, 'x', { minutesLeft: 12 }));
    renderLogin();
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 12 minutes');
  });

  it('ACCOUNT_LOCKED without minutes falls back to a generic locked message', async () => {
    failWith(new DomainError('ACCOUNT_LOCKED', 423, 'x'));
    renderLogin();
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('locked for a while');
  });

  it('ACCOUNT_DISABLED and network failures have their own messages', async () => {
    queue.push(new DomainError('ACCOUNT_DISABLED', 403, 'x'));
    renderLogin();
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('has been disabled');
    queue.push(new DomainError('NETWORK', 0, 'x'));
    await submit();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('could not be reached'));
  });

  it('computes minutes from lockedUntil', () => {
    const in5 = new Date(Date.now() + 4.2 * 60000).toISOString();
    expect(lockMinutes({ details: { lockedUntil: in5 } })).toBe(5);
    expect(lockMinutes({})).toBeNull();
  });
});

describe('login page', () => {
  it('has no demo user list or password hints, and shows the not-GxP notice', () => {
    renderLogin();
    expect(screen.queryByText(/Nadia|Aa@/)).toBeNull();
    expect(screen.getByText(/not a validated GxP record system/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Username/)).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText(/^Password/)).toHaveAttribute('autocomplete', 'current-password');
  });

  it('toggles password visibility', () => {
    renderLogin();
    const pw = screen.getByLabelText(/^Password/);
    expect(pw).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pw).toHaveAttribute('type', 'text');
  });

  it('warns when Caps Lock is on', () => {
    renderLogin();
    fireEvent.keyDown(screen.getByLabelText(/^Password/), { key: 'A', modifierCapsLock: true });
    expect(screen.getByText('Caps Lock is on')).toBeInTheDocument();
  });

  it('signed-in users are sent to next (or the start page); temporary passwords to /change-password', () => {
    renderLogin({ user }, '/login?next=%2Fc%2Fadwia%2Fsuppliers');
    expect(screen.getByTestId('where')).toHaveTextContent('/c/adwia/suppliers');
  });
  it('mustChangePassword goes to /change-password', () => {
    renderLogin({ user, mustChangePassword: true }, '/login?next=%2Fc%2Fadwia');
    expect(screen.getByTestId('where')).toHaveTextContent('/change-password?next=%2Fc%2Fadwia');
  });
});

describe('RTL: editable fields follow the page direction', () => {
  it('the username and password inputs have no hard-coded dir="ltr" in Arabic', async () => {
    const { setLanguage } = await import('@/i18n');
    await setLanguage('ar');
    try {
      renderLogin();
      expect(document.documentElement.dir).toBe('rtl');
      for (const input of document.querySelectorAll('input')) {
        expect(input.getAttribute('dir')).not.toBe('ltr');
        expect(input.closest('[dir="ltr"]')).toBeNull();
        expect(input.closest('[dir="auto"]')).toBeNull();
        expect(input.getAttribute('style') ?? '').not.toMatch(/bidi/);
        expect(getComputedStyle(input).direction).toBe('rtl');
        expect(getComputedStyle(input).unicodeBidi).not.toBe('plaintext');
      }
    } finally {
      await setLanguage('en');
    }
  });
});

describe('QA-39: remember me', () => {
  it('the checkbox sends remember: true and stores only the username', async () => {
    renderLogin();
    fireEvent.click(screen.getByLabelText(/Remember me/));
    await submit('nadia', 'Right#Pass1');
    await waitFor(() => expect(calls[0]).toEqual(['nadia', 'Right#Pass1', true]));
    await waitFor(() => expect(localStorage.getItem('qa.lastUsername')).toBe('nadia'));
    expect(JSON.stringify({ ...localStorage })).not.toContain('Right#Pass1');
  });

  it('pre-fills the last username and ticks Remember me; signing in without it clears the value', async () => {
    localStorage.setItem('qa.lastUsername', 'nadia');
    renderLogin();
    expect(screen.getByLabelText(/^Username/)).toHaveValue('nadia');
    const box = screen.getByLabelText(/Remember me/) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    await submit('nadia', 'Right#Pass1');
    await waitFor(() => expect(calls[0]).toEqual(['nadia', 'Right#Pass1', false]));
    await waitFor(() => expect(localStorage.getItem('qa.lastUsername')).toBeNull());
  });
});
