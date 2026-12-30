// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUser } from '@/domain/schemas';
import { DomainError } from '@/data/errors';
import { adwia } from '../../domain/fixtures';
import { renderFeature, userWith } from './harness';

// Plain recorder (not vi.fn): vitest would report the rejected promises of vi.fn() mocks as unhandled.
const rec = vi.hoisted(() => ({ directory: [] as { id: string; name: string; username: string }[], users: [] as unknown[], calls: [] as unknown[], error: null as unknown }));
vi.mock('@/data/hooks', () => ({
  useCompany: () => ({ data: (globalThis as { __company?: unknown }).__company, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() }),
  useSaveCompany: () => ({ mutateAsync: () => Promise.resolve(), isPending: false }),
  usePlatform: () => ({ data: { revision: 1, companies: [], users: [] }, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() }),
  useAdminUsers: () => ({ data: rec.users, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() }),
  useUserDirectory: () => ({ data: rec.directory, isPending: false, isError: false, error: null }),
  useUpdateMemberships: () => ({
    isPending: false,
    mutateAsync: (b: unknown) => {
      rec.calls.push(b);
      return rec.error ? Promise.reject(rec.error) : Promise.resolve({});
    },
  }),
}));

type Role = AdminUser['memberships'][number]['role'];
const user = (id: string, name: string, role: Role | null, over: Partial<AdminUser> = {}): AdminUser => ({
  id, username: id, name, title: 'T', platformAdmin: false, active: true,
  memberships: role ? [{ companyId: 'adwia', role }] : [],
  hasPassword: true, mustChangePassword: false, lockedUntil: null, passwordChangedAt: null, ...over,
});

beforeEach(() => {
  rec.calls = [];
  rec.error = null;
  (globalThis as { __company?: unknown }).__company = adwia;
});

async function open(users: AdminUser[], who = userWith('QA_MANAGER')) {
  rec.users = users;
  rec.directory = (users as AdminUser[]).filter((u) => u.active).map((u) => ({ id: u.id, name: u.name, username: u.username }));
  const { routes } = await import('@/features/settings/routes');
  renderFeature(routes, { path: '/c/adwia/settings/users', user: who });
  await screen.findByTestId(`member-${users.find((u) => u.memberships.length)!.id}`);
}

describe('QA-38: a QA Manager manages members of their own company', () => {
  it('removing the only manager is refused and nothing is saved', async () => {
    await open([user('m', 'Mona Manager', 'QA_MANAGER'), user('v', 'Vic Viewer', 'VIEWER')]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove: Mona Manager' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('A company needs a QA Manager')).toBeInTheDocument();
    expect(rec.calls).toEqual([]);
  });

  it('demoting the only manager is refused', async () => {
    await open([user('m', 'Mona Manager', 'QA_MANAGER')]);
    fireEvent.change(screen.getByLabelText('Role: Mona Manager'), { target: { value: 'VIEWER' } });
    expect(await screen.findByText('A company needs a QA Manager')).toBeInTheDocument();
    expect(rec.calls).toEqual([]);
  });

  it('removing a non-manager sends the full list without this company and keeps other companies', async () => {
    await open([
      user('m', 'Mona Manager', 'QA_MANAGER'),
      user('v', 'Vic Viewer', 'VIEWER', { memberships: [{ companyId: 'nova-labs', role: 'QA_OFFICER' }, { companyId: 'adwia', role: 'VIEWER' }] }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove: Vic Viewer' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(rec.calls).toEqual([{ id: 'v', memberships: [{ companyId: 'nova-labs', role: 'QA_OFFICER' }] }]));
  });

  it('with two managers one can be demoted', async () => {
    await open([user('m', 'Mona Manager', 'QA_MANAGER'), user('n', 'Nour Manager', 'QA_MANAGER')]);
    fireEvent.change(screen.getByLabelText('Role: Mona Manager'), { target: { value: 'QA_OFFICER' } });
    await waitFor(() => expect(rec.calls).toEqual([{ id: 'm', memberships: [{ companyId: 'adwia', role: 'QA_OFFICER' }] }]));
  });

  it('the server LAST_MANAGER error is shown in plain words', async () => {
    rec.error = new DomainError('LAST_MANAGER', 422, 'x');
    await open([user('m', 'Mona Manager', 'QA_MANAGER'), user('n', 'Nour Manager', 'QA_MANAGER')]);
    fireEvent.change(screen.getByLabelText('Role: Mona Manager'), { target: { value: 'VIEWER' } });
    expect(await screen.findByText('A company needs at least one QA Manager.')).toBeInTheDocument();
  });

  it('adds an existing active user; disabled users, platform admins and current members are not offered', async () => {
    await open([
      user('m', 'Mona Manager', 'QA_MANAGER'),
      user('o', 'Omar Open', null),
      user('d', 'Dan Disabled', null, { active: false }),
      user('p', 'Pat Platform', null, { platformAdmin: true }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Add member' }));
    const dlg = within(await screen.findByRole('dialog'));
    const options = dlg.getAllByRole('option').map((o) => o.textContent);
    expect(options).toContain('Omar Open (o)');
    expect(options.join()).not.toMatch(/Dan Disabled|Pat Platform|Mona Manager/);
    fireEvent.change(dlg.getByLabelText(/^User/), { target: { value: 'o' } });
    fireEvent.change(dlg.getByLabelText(/^Role/), { target: { value: 'VIEWER' } });
    fireEvent.click(dlg.getByRole('button', { name: 'Add member' }));
    await waitFor(() => expect(rec.calls).toEqual([{ id: 'o', memberships: [{ companyId: 'adwia', role: 'VIEWER' }] }]));
  });

  it('explains when there is nobody to add', async () => {
    await open([user('m', 'Mona Manager', 'QA_MANAGER')]);
    fireEvent.click(screen.getByRole('button', { name: 'Add member' }));
    expect(await screen.findByText(/no other active user to add/i)).toBeInTheDocument();
  });
});

describe('creating users and passwords is not offered here', () => {
  it('a QA Manager sees "ask your administrator" and no create or password controls', async () => {
    await open([user('m', 'Mona Manager', 'QA_MANAGER')]);
    expect(screen.getByText(/Ask your administrator to create users or set passwords/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Platform users/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /password|New user|Create/i })).toBeNull();
  });

  it('a platform admin gets a link to Platform users', async () => {
    await open([user('m', 'Mona Manager', 'QA_MANAGER')], userWith('ADMIN'));
    expect(screen.getByRole('link', { name: 'Open Platform users' })).toHaveAttribute('href', '/platform/users');
  });

  it('a viewer sees the list without any change controls or notes', async () => {
    await open([user('m', 'Mona Manager', 'QA_MANAGER')], userWith('VIEWER'));
    expect(screen.queryByRole('button', { name: 'Add member' })).toBeNull();
    expect(screen.queryByLabelText('Role: Mona Manager')).toBeNull();
    expect(screen.queryByText(/Ask your administrator/)).toBeNull();
  });
});
