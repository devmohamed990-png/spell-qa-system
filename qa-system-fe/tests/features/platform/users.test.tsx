// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { DomainError } from '@/data/errors';
import type { AdminUser } from '@/domain/schemas';
import { UsersPage } from '@/features/platform/UsersPage';
import { statusesOf, withMembership } from '@/features/platform/memberships';
import { ok, renderFeature, userWith } from '../settings/harness';

// Plain recorders (not vi.fn): vitest would report the rejected promises of vi.fn() mocks as unhandled.
const rec = vi.hoisted(() => ({
  users: [] as unknown[],
  calls: {} as Record<string, unknown[]>,
  errors: {} as Record<string, unknown>,
}));
const call = (name: string, body: unknown) => {
  (rec.calls[name] ??= []).push(body);
  const err = rec.errors[name];
  return err ? Promise.reject(err) : Promise.resolve({});
};
vi.mock('@/data/hooks', () => {
  const mut = (name: string) => () => ({ isPending: false, mutateAsync: (b: unknown) => call(name, b) });
  return {
    usePlatform: () => ({
      data: {
        revision: 1,
        users: [],
        companies: [
          { id: 'adwia', name: 'ADWIA Pharmaceuticals', shortName: 'ADWIA', primaryColor: '#2F6FED', logoDataUrl: null, active: true },
          { id: 'nova-labs', name: 'Nova Labs', shortName: 'Nova', primaryColor: '#1D5FB5', logoDataUrl: null, active: true },
        ],
      },
      isPending: false, isError: false, error: null, refetch: () => Promise.resolve(),
    }),
    useAdminUsers: () => ({ data: rec.users, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() }),
    useCreateUser: mut('create'),
    useUpdateUser: mut('update'),
    useUpdateMemberships: mut('memberships'),
    useSetUserPassword: mut('password'),
    useUnlockUser: mut('unlock'),
  };
});

const mk = (over: Partial<AdminUser> & { id: string; name: string }): AdminUser => ({
  username: over.id, title: 'QA', platformAdmin: false, active: true, memberships: [], hasPassword: true, mustChangePassword: false, lockedUntil: null, passwordChangedAt: '2026-11-03T09:00:00Z',
  ...over,
});
const FUTURE = new Date(Date.now() + 10 * 60000).toISOString();

function open(users: AdminUser[]) {
  rec.users = users;
  return renderFeature(<UsersPage />, { path: '/platform/users', mount: '/platform/*', user: userWith('ADMIN') });
}
const row = (name: string) => screen.getByText(name).closest('tr')!;

beforeEach(() => {
  rec.calls = {};
  rec.errors = {};
});

describe('status chips (QA-31, QA-33, QA-37)', () => {
  it('computes the chips', () => {
    const base = { active: true, hasPassword: true, mustChangePassword: false, lockedUntil: null };
    expect(statusesOf(base)).toEqual(['active']);
    expect(statusesOf({ ...base, active: false })).toEqual(['disabled']);
    expect(statusesOf({ ...base, lockedUntil: FUTURE })).toEqual(['locked']);
    expect(statusesOf({ ...base, lockedUntil: '2020-01-01T00:00:00Z' })).toEqual(['active']);
    expect(statusesOf({ ...base, mustChangePassword: true })).toEqual(['mustChange']);
    expect(statusesOf({ ...base, hasPassword: false, mustChangePassword: true })).toEqual(['noPassword']);
  });

  it('shows the chips, last password change, and an Unlock action only for locked users', () => {
    open([
      mk({ id: 'a', name: 'Alice Active' }),
      mk({ id: 'l', name: 'Lena Locked', lockedUntil: FUTURE }),
      mk({ id: 'm', name: 'Mo Must', mustChangePassword: true }),
      mk({ id: 'n', name: 'Nora None', hasPassword: false, passwordChangedAt: null }),
      mk({ id: 'd', name: 'Dan Disabled', active: false }),
    ]);
    expect(within(row('Alice Active')).getByText('Active')).toBeInTheDocument();
    expect(within(row('Alice Active')).getByText('03/11/2026')).toBeInTheDocument();
    expect(within(row('Lena Locked')).getByText('Locked')).toBeInTheDocument();
    expect(within(row('Mo Must')).getByText('Must change password')).toBeInTheDocument();
    expect(within(row('Nora None')).getByText('No password set')).toBeInTheDocument();
    expect(within(row('Nora None')).getByText('Never')).toBeInTheDocument();
    expect(within(row('Dan Disabled')).getByText('Disabled')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Unlock:/ })).toHaveLength(1);
  });

  it('filters by status and searches by username', async () => {
    open([mk({ id: 'a', name: 'Alice Active' }), mk({ id: 'l', name: 'Lena Locked', lockedUntil: FUTURE, username: 'lena.l' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Status' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Locked' }));
    expect(screen.queryByText('Alice Active')).toBeNull();
    expect(screen.getByText('Lena Locked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Clear$/ }));
    expect(screen.getByText('Alice Active')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lena.l' } });
    expect(screen.queryByText('Alice Active')).toBeNull();
  });

  it('Unlock calls the hook', async () => {
    open([mk({ id: 'l', name: 'Lena Locked', lockedUntil: FUTURE })]);
    fireEvent.click(screen.getByRole('button', { name: 'Unlock: Lena Locked' }));
    await waitFor(() => expect(rec.calls.unlock).toEqual([{ id: 'l' }]));
  });
});

describe('QA-35: new user dialog', () => {
  const openDialog = async () => {
    open([mk({ id: 'a', name: 'Alice Active' })]);
    fireEvent.click(screen.getByRole('button', { name: 'New user' }));
    return within(await screen.findByRole('dialog'));
  };

  it('validates the username live and keeps Create disabled until everything is valid', async () => {
    const dlg = await openDialog();
    const create = dlg.getByRole('button', { name: 'Create user' });
    expect(create).toBeDisabled();
    fireEvent.change(dlg.getByLabelText(/^Full name/), { target: { value: 'Zed Tester' } });
    fireEvent.change(dlg.getByLabelText(/^Username/), { target: { value: 'Zed T' } });
    expect(dlg.getByText(/Use 3 to 40 characters: lower-case/)).toBeInTheDocument();
    fireEvent.change(dlg.getByLabelText(/^Username/), { target: { value: 'zed.t' } });
    expect(dlg.queryByText(/Use 3 to 40 characters: lower-case/)).toBeNull();
    fireEvent.change(dlg.getByLabelText(/^Temporary password/), { target: { value: 'weak' } });
    expect(create).toBeDisabled();
    expect(dlg.getByText(/must change this password at first sign-in/i)).toBeInTheDocument();
  });

  it('Generate fills a policy-valid, visible password; creating sends the whole body', async () => {
    const dlg = await openDialog();
    fireEvent.change(dlg.getByLabelText(/^Full name/), { target: { value: 'Zed Tester' } });
    fireEvent.change(dlg.getByLabelText(/^Job title/), { target: { value: 'Analyst' } });
    fireEvent.change(dlg.getByLabelText(/^Username/), { target: { value: 'zed.t' } });
    fireEvent.click(dlg.getByRole('button', { name: 'Generate' }));
    const pw = dlg.getByLabelText(/^Temporary password/) as HTMLInputElement;
    expect(pw.type).toBe('text');
    expect(pw.value).toHaveLength(14);
    fireEvent.click(dlg.getByRole('button', { name: 'Add company' }));
    fireEvent.change(dlg.getByLabelText('Role: ADWIA Pharmaceuticals'), { target: { value: 'QA_MANAGER' } });
    fireEvent.click(dlg.getByLabelText(/^Platform administrator/));
    fireEvent.click(dlg.getByRole('button', { name: 'Create user' }));
    await waitFor(() => expect(rec.calls.create).toHaveLength(1));
    expect(rec.calls.create![0]).toEqual({
      name: 'Zed Tester', title: 'Analyst', username: 'zed.t', password: pw.value, platformAdmin: true,
      memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }],
    });
  });

  it('USERNAME_TAKEN is shown on the username field', async () => {
    rec.errors.create = new DomainError('USERNAME_TAKEN', 409, 'x');
    const dlg = await openDialog();
    fireEvent.change(dlg.getByLabelText(/^Full name/), { target: { value: 'Zed Tester' } });
    fireEvent.change(dlg.getByLabelText(/^Username/), { target: { value: 'alice' } });
    fireEvent.click(dlg.getByRole('button', { name: 'Generate' }));
    fireEvent.click(dlg.getByRole('button', { name: 'Create user' }));
    expect(await dlg.findByText('This username is already in use.')).toBeInTheDocument();
  });
});

describe('QA-36: set password', () => {
  it('warns, then calls the hook with the user id and the temporary password', async () => {
    open([mk({ id: 'a', name: 'Alice Active', username: 'alice' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Set password: Alice Active' }));
    const dlg = within(await screen.findByRole('dialog'));
    expect(dlg.getByText(/must change this password at the next sign-in and will be signed out everywhere/)).toBeInTheDocument();
    const submit = dlg.getByRole('button', { name: 'Set password' });
    expect(submit).toBeDisabled();
    fireEvent.change(dlg.getByLabelText(/^Temporary password/), { target: { value: 'Temp#Pass1234' } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(rec.calls.password).toEqual([{ id: 'a', password: 'Temp#Pass1234' }]));
  });
});

describe('edit, roles and QA-37', () => {
  it('disabling a user asks for confirmation first', async () => {
    open([mk({ id: 'a', name: 'Alice Active' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit: Alice Active' }));
    const dlg = within(await screen.findByRole('dialog'));
    fireEvent.click(dlg.getByLabelText(/^Account is active/));
    fireEvent.click(dlg.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Disable Alice Active?')).toBeInTheDocument();
    expect(rec.calls.update).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Disable user' }));
    await waitFor(() => expect(rec.calls.update).toEqual([{ id: 'a', name: 'Alice Active', title: 'QA', platformAdmin: false, active: false }]));
  });

  it('promoting asks for confirmation; LAST_ADMIN from the server is shown', async () => {
    rec.errors.update = new DomainError('LAST_ADMIN', 422, 'x');
    open([mk({ id: 'a', name: 'Alice Admin', platformAdmin: true })]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit: Alice Admin' }));
    const dlg = within(await screen.findByRole('dialog'));
    fireEvent.click(dlg.getByLabelText(/^Platform administrator/));
    fireEvent.click(dlg.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Remove administrator right from Alice Admin?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove right' }));
    expect(await screen.findByText('There must be at least one active platform administrator.')).toBeInTheDocument();
  });

  it('roles dialog saves the full membership list', async () => {
    open([mk({ id: 'a', name: 'Alice Active', memberships: [{ companyId: 'adwia', role: 'VIEWER' }] })]);
    fireEvent.click(screen.getByRole('button', { name: 'Roles: Alice Active' }));
    const dlg = within(await screen.findByRole('dialog'));
    fireEvent.change(dlg.getByLabelText('Role: ADWIA Pharmaceuticals'), { target: { value: 'QA_OFFICER' } });
    fireEvent.click(dlg.getByRole('button', { name: 'Add company' }));
    fireEvent.click(dlg.getByRole('button', { name: 'Save roles' }));
    await waitFor(() => expect(rec.calls.memberships).toEqual([{ id: 'a', memberships: [{ companyId: 'adwia', role: 'QA_OFFICER' }, { companyId: 'nova-labs', role: 'QA_OFFICER' }] }]));
  });
});

describe('withMembership', () => {
  it('adds, changes and removes one company entry', () => {
    const base = [{ companyId: 'a', role: 'VIEWER' as const }];
    expect(withMembership(base, 'b', 'QA_MANAGER')).toEqual([...base, { companyId: 'b', role: 'QA_MANAGER' }]);
    expect(withMembership(base, 'a', 'QA_OFFICER')).toEqual([{ companyId: 'a', role: 'QA_OFFICER' }]);
    expect(withMembership(base, 'a', null)).toEqual([]);
  });
});
void ok;
