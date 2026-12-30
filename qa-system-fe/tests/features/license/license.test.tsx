// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AuthContext } from '@/app/auth';
import { ToastProvider } from '@/components/ui';
import { DomainError } from '@/data/errors';
import type { AppUser, LicenseStatus } from '@/domain/schemas';
import { LicenseExpiryBanner } from '@/features/license/LicenseExpiryBanner';
import { LicenseGate } from '@/features/license/LicenseGate';
import { LicensePage } from '@/features/license/LicensePage';

// Plain recorders (not vi.fn): vitest would report the rejected promises of vi.fn() mocks as unhandled.
const rec = vi.hoisted(() => ({ status: null as unknown, calls: [] as unknown[], error: null as unknown }));
vi.mock('@/data/hooks', () => ({
  useLicense: () => ({ data: rec.status, isPending: false, isError: false, error: null, refetch: () => Promise.resolve() }),
  useActivateLicense: () => ({
    isPending: false,
    mutateAsync: (key: string) => {
      rec.calls.push(key);
      return rec.error ? Promise.reject(rec.error) : Promise.resolve(rec.status);
    },
  }),
}));

const base: LicenseStatus = { installationId: 'QA-ABCD-EFGH-JKLM-NPQR', source: 'file', licensed: true, failure: null, licensee: 'ADWIA Pharmaceuticals', issued: '2026-01-01', expires: '2027-12-31', daysLeft: 300 };
const admin: AppUser = { id: 'a', username: 'admin', name: 'Admin', title: '', platformAdmin: true, active: true, memberships: [] };
const manager: AppUser = { ...admin, id: 'm', platformAdmin: false, memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }] };

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname}</p>;
}
function renderIn(ui: React.ReactNode, user: AppUser | null = admin) {
  return render(
    <AuthContext.Provider value={{ user, signIn: () => undefined, signOut: () => undefined, loading: false }}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/login" element={<Where />} />
            <Route path="*" element={ui} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  rec.status = base;
  rec.calls = [];
  rec.error = null;
  sessionStorage.clear();
});

describe('QA-42: the gate', () => {
  it('shows only the activation page while unlicensed', () => {
    rec.status = { ...base, licensed: false, failure: 'MISSING', licensee: null, expires: null, daysLeft: null };
    renderIn(<LicenseGate><p>the app</p></LicenseGate>);
    expect(screen.getByRole('heading', { name: 'Activate Spell QA System' })).toBeInTheDocument();
    expect(screen.queryByText('the app')).toBeNull();
    expect(screen.getByTestId('installation-id')).toHaveTextContent('QA-ABCD-EFGH-JKLM-NPQR');
    expect(screen.getByText(/Send this installation ID to Spell Software/)).toBeInTheDocument();
  });

  it('shows the app when licensed', () => {
    renderIn(<LicenseGate><p>the app</p></LicenseGate>);
    expect(screen.getByText('the app')).toBeInTheDocument();
  });

  it('explains an expired, foreign or invalid stored key', () => {
    rec.status = { ...base, licensed: false, failure: 'EXPIRED', expires: '2026-06-30' };
    const { unmount } = renderIn(<LicenseGate><p>the app</p></LicenseGate>);
    expect(screen.getByTestId('license-failure')).toHaveTextContent('expired on 30/06/2026');
    unmount();
    rec.status = { ...base, licensed: false, failure: 'OTHER_INSTALLATION' };
    const second = renderIn(<LicenseGate><p>x</p></LicenseGate>);
    expect(screen.getByTestId('license-failure')).toHaveTextContent('different installation');
    second.unmount();
    rec.status = { ...base, licensed: false, failure: 'INVALID' };
    renderIn(<LicenseGate><p>x</p></LicenseGate>);
    expect(screen.getByTestId('license-failure')).toHaveTextContent('stored key is not valid');
  });
});

describe('QA-40 / QA-43: activation form', () => {
  beforeEach(() => {
    rec.status = { ...base, licensed: false, failure: 'MISSING' };
  });
  const key = (v: string) => fireEvent.change(screen.getByLabelText(/^License key/), { target: { value: v } });

  it('Activate stays disabled for a short key, sends the key with whitespace stripped, then goes to /login', async () => {
    renderIn(<LicenseGate><p>the app</p></LicenseGate>);
    const btn = screen.getByRole('button', { name: 'Activate' });
    expect(btn).toBeDisabled();
    key('  abc.def\n  ghijklmnop  ');
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    await waitFor(() => expect(rec.calls).toEqual(['abc.defghijklmnop']));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/login'));
  });

  it.each([
    ['LICENSE_INVALID', 'not valid'],
    ['LICENSE_OTHER_INSTALLATION', 'different installation'],
    ['LICENSE_EXPIRED', 'has expired'],
    ['FORBIDDEN', 'platform administrator'],
  ])('maps %s to a translated message', async (code, text) => {
    rec.error = new DomainError(code, 422, 'x');
    renderIn(<LicenseGate><p>the app</p></LicenseGate>);
    key('x'.repeat(40));
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.queryByTestId('where')).toBeNull();
  });

  it('Copy writes the installation id to the clipboard', async () => {
    const writes: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s: string) => { writes.push(s); return Promise.resolve(); } } });
    renderIn(<LicenseGate><p>the app</p></LicenseGate>);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writes).toEqual(['QA-ABCD-EFGH-JKLM-NPQR']));
    expect(await screen.findByText('Installation ID copied')).toBeInTheDocument();
  });
});

describe('QA-44: expiry banner', () => {
  it('shows at 30 days, not at 31', () => {
    rec.status = { ...base, daysLeft: 31 };
    const { unmount } = renderIn(<LicenseExpiryBanner />);
    expect(screen.queryByTestId('license-banner')).toBeNull();
    unmount();
    rec.status = { ...base, daysLeft: 30 };
    renderIn(<LicenseExpiryBanner />);
    expect(screen.getByTestId('license-banner')).toHaveAttribute('data-level', 'warn');
    expect(screen.getByText(/expires in 30 days/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open License' })).toHaveAttribute('href', '/platform/license');
  });

  it('turns red at 7 days', () => {
    rec.status = { ...base, daysLeft: 7 };
    renderIn(<LicenseExpiryBanner />);
    expect(screen.getByTestId('license-banner')).toHaveAttribute('data-level', 'critical');
  });

  it('is only for platform admins and can be dismissed for the session', () => {
    rec.status = { ...base, daysLeft: 10 };
    const first = renderIn(<LicenseExpiryBanner />, manager);
    expect(screen.queryByTestId('license-banner')).toBeNull();
    first.unmount();
    renderIn(<LicenseExpiryBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByTestId('license-banner')).toBeNull();
    expect(sessionStorage.getItem('qa.licenseBannerDismissed')).toBe('warn');
  });
});

describe('Platform -> License', () => {
  it('shows status, licensee, dates and days left; admins can replace the license', async () => {
    renderIn(<LicensePage />);
    expect(screen.getByTestId('license-badge')).toHaveTextContent('Active');
    expect(screen.getByText('ADWIA Pharmaceuticals')).toBeInTheDocument();
    expect(screen.getByText('31/12/2027')).toBeInTheDocument();
    expect(screen.getByTestId('days-left')).toHaveTextContent('300');
    fireEvent.click(screen.getByRole('button', { name: 'Replace license' }));
    const dlg = within(await screen.findByRole('dialog'));
    fireEvent.change(dlg.getByLabelText(/^License key/), { target: { value: 'k'.repeat(30) } });
    fireEvent.click(dlg.getByRole('button', { name: 'Replace license' }));
    await waitFor(() => expect(rec.calls).toEqual(['k'.repeat(30)]));
  });

  it('a non-admin does not get the Replace license button; perpetual and expiring badges', () => {
    rec.status = { ...base, expires: null, daysLeft: null };
    const first = renderIn(<LicensePage />, manager);
    expect(screen.queryByRole('button', { name: 'Replace license' })).toBeNull();
    expect(screen.getByText('Perpetual')).toBeInTheDocument();
    first.unmount();
    rec.status = { ...base, daysLeft: 12 };
    renderIn(<LicensePage />);
    expect(screen.getByTestId('license-badge')).toHaveTextContent('Expires soon');
  });
});
