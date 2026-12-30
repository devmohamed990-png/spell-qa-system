// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { ToastProvider } from '@/components/ui';
import { AuthContext } from '@/app/auth';
import { DomainError } from '@/data/errors';
import { ChangePasswordForm, ChangePasswordRoute } from '@/features/auth/ChangePasswordPage';
import { strengthOf } from '@/features/auth/PasswordPolicy';
import type { AppUser } from '@/domain/schemas';

// plain functions: vitest would report the rejected promises of vi.fn() mocks as unhandled
const state = vi.hoisted(() => ({ calls: [] as unknown[], error: null as unknown, pending: false }));
vi.mock('@/data/hooks', () => ({
  useChangePassword: () => ({
    isPending: state.pending,
    mutateAsync: (body: unknown) => {
      state.calls.push(body);
      return state.error ? Promise.reject(state.error) : Promise.resolve();
    },
  }),
}));

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
function renderForm(next: string | null = null) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/change-password']}>
        <Routes>
          <Route path="/change-password" element={<ChangePasswordForm username="nadia" next={next} required />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fill = (current = 'Old#Pass123', pw = 'New#Pass12345', confirm = pw) => {
  type(/^Current password/, current);
  type(/^New password/, pw);
  type(/^Confirm new password/, confirm);
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
const check = (key: string) => document.querySelector(`[data-check="${key}"]`)!.getAttribute('data-met');

beforeEach(() => {
  state.calls.length = 0;
  state.error = null;
});

describe('QA-32: live policy checklist and strength meter', () => {
  it('ticks each rule as the password satisfies it', () => {
    renderForm();
    type(/^New password/, 'abc');
    expect(check('lower')).toBe('true');
    expect(check('upper')).toBe('false');
    expect(check('length')).toBe('false');
    type(/^New password/, 'Abcdef1!');
    for (const k of ['length', 'upper', 'lower', 'digit', 'special', 'username']) expect(check(k)).toBe('true');
    expect(screen.getByTestId('strength-label')).toHaveTextContent('Good');
  });
  it('a password equal to the username fails the username rule', () => {
    renderForm();
    type(/^New password/, 'nadia');
    expect(check('username')).toBe('false');
  });
  it('strength grows with the checks', () => {
    expect(strengthOf('', 'u')).toBe('none');
    expect(strengthOf('abc', 'u')).toBe('weak');
    expect(strengthOf('Abcdef1x', 'u')).toBe('fair');
    expect(strengthOf('Abcdef1!', 'u')).toBe('good');
    expect(strengthOf('Abcdef1!Abcdef1!', 'u')).toBe('strong');
  });
  it('submit stays disabled until current, a policy-valid new password and a matching confirmation are given', () => {
    renderForm();
    const btn = screen.getByRole('button', { name: 'Change password' });
    expect(btn).toBeDisabled();
    fill('Old#Pass123', 'weak', 'weak');
    expect(btn).toBeDisabled();
    fill('Old#Pass123', 'New#Pass12345', 'New#Pass1234');
    expect(btn).toBeDisabled();
    expect(screen.getByText('The two passwords do not match.')).toBeInTheDocument();
    fill();
    expect(btn).toBeEnabled();
  });
});

describe('QA-34: change password', () => {
  it('sends current and new password, then continues to next', async () => {
    renderForm('/c/adwia/suppliers');
    fill();
    submit();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/c/adwia/suppliers'));
    expect(state.calls).toEqual([{ currentPassword: 'Old#Pass123', newPassword: 'New#Pass12345' }]);
  });

  it.each([
    ['WRONG_PASSWORD', 'The current password is not correct.'],
    ['SAME_PASSWORD', 'The new password must be different from the current one.'],
    ['WEAK_PASSWORD', 'does not meet the requirements'],
  ])('maps %s to a translated message and stays on the form', async (code, text) => {
    state.error = new DomainError(code, 400, 'x');
    renderForm();
    fill();
    submit();
    expect(await screen.findByText(new RegExp(text.replace(/[.]/g, '\\.')))).toBeInTheDocument();
    expect(screen.queryByTestId('where')).toBeNull();
  });
});

describe('QA-33: required mode', () => {
  const user: AppUser = { id: 'u1', username: 'nadia', name: 'Nadia', title: 'QA', platformAdmin: false, active: true, memberships: [] };
  it('explains why, offers Sign out and has no navigation', () => {
    let signedOut = 0;
    render(
      <AuthContext.Provider value={{ user, mustChangePassword: true, signIn: () => undefined, signOut: () => { signedOut += 1; }, loading: false }}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/change-password']}>
            <Routes>
              <Route path="/change-password" element={<ChangePasswordRoute />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>,
    );
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument();
    expect(screen.getByText(/temporary password/)).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signedOut).toBe(1);
  });
  it('without a temporary password the route redirects away', () => {
    render(
      <AuthContext.Provider value={{ user, mustChangePassword: false, signIn: () => undefined, signOut: () => undefined, loading: false }}>
        <MemoryRouter initialEntries={['/change-password']}>
          <Routes>
            <Route path="/change-password" element={<ChangePasswordRoute />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByTestId('where')).toHaveTextContent('/platform/change-password');
  });
});
