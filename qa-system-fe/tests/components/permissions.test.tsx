// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { AuthContext, Can, RequireMember, RequirePermission, useCan } from '@/app/auth';
import type { AppUser, Role } from '@/domain/schemas';

const user = (role: Role, companyId = 'adwia'): AppUser => ({ id: 'u', name: 'U', title: 't', username: 'u', active: true, platformAdmin: false, memberships: [{ companyId, role }] });

function Probe() {
  const manage = useCan('consignment.manage');
  return <span>{manage ? 'can-manage' : 'cannot-manage'}</span>;
}

function renderAs(u: AppUser | null, path = '/c/adwia') {
  return render(
    <AuthContext.Provider value={{ user: u, signIn: () => {}, signOut: () => {}, loading: false }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/c/:companyId"
            element={
              <RequireMember>
                <Probe />
                <Can perm="settings.manage" fallback={<span>no-settings</span>}>
                  <span>settings-button</span>
                </Can>
                <RequirePermission perm="evaluation.approve">
                  <span>approve-page</span>
                </RequirePermission>
              </RequireMember>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('permission gating', () => {
  it('QA_MANAGER sees everything', () => {
    renderAs(user('QA_MANAGER'));
    expect(screen.getByText('can-manage')).toBeInTheDocument();
    expect(screen.getByText('settings-button')).toBeInTheDocument();
    expect(screen.getByText('approve-page')).toBeInTheDocument();
  });
  it('VIEWER cannot manage, change settings or approve', () => {
    renderAs(user('VIEWER'));
    expect(screen.getByText('cannot-manage')).toBeInTheDocument();
    expect(screen.getByText('no-settings')).toBeInTheDocument();
    expect(screen.queryByText('approve-page')).not.toBeInTheDocument();
    expect(screen.getByText('You do not have access')).toBeInTheDocument();
  });
  it('a non-member is forbidden from the company', () => {
    renderAs(user('QA_MANAGER', 'nova-labs'));
    expect(screen.getByText('You do not have access')).toBeInTheDocument();
    expect(screen.queryByText('can-manage')).not.toBeInTheDocument();
  });
});
