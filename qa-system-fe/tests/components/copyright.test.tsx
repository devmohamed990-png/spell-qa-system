// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import i18n, { setLanguage } from '@/i18n';
import { AuthContext } from '@/app/auth';
import { Copyright } from '@/components/brand/Copyright';
import { LoginPage } from '@/features/auth/LoginPage';

const year = new Date().getFullYear();
afterEach(async () => {
  await setLanguage('en');
});

describe('Spell Software copyright', () => {
  it('English text with the current year', () => {
    render(<Copyright />);
    expect(screen.getByTestId('copyright')).toHaveTextContent(`© ${year} Spell Software. All rights reserved.`);
  });

  it('Arabic text keeps the Latin part isolated with LRI and PDI', async () => {
    await setLanguage('ar');
    render(<Copyright />);
    const text = screen.getByTestId('copyright').textContent ?? '';
    expect(text).toBe(`جميع الحقوق محفوظة \u2066© ${year} Spell Software\u2069`);
    expect(i18n.t('brand.copyright', { year })).toContain('\u2066');
  });

  it('the login page shows it', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthContext.Provider value={{ user: null, signIn: () => undefined, signOut: () => undefined, loading: false }}>
          <MemoryRouter><LoginPage /></MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    expect(screen.getAllByTestId('copyright').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('copyright')[0]).toHaveTextContent(`© ${year} Spell Software`);
    // the brand panel shows the copyright instead of the old "not a validated GxP system" footer line
    expect(screen.queryByText('Spell QA MVP. Not a validated GxP system.')).toBeNull();
  });
});
