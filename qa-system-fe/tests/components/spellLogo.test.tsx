// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { AuthContext } from '@/app/auth';
import { SpellLogo, SpellMark } from '@/components/brand/SpellLogo';
import { LoginPage } from '@/features/auth/LoginPage';

describe('Spell logo', () => {
  it('SpellMark renders an svg with a unique gradient id per instance', () => {
    const { container } = render(<><SpellMark /><SpellMark size={64} title="Spell" /></>);
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(2);
    const ids = [...container.querySelectorAll('linearGradient')].map((g) => g.id);
    expect(new Set(ids).size).toBe(2);
    for (const svg of svgs) expect(svg.querySelector('rect')!.getAttribute('fill')).toMatch(/^url\(#.+\)$/);
    expect(svgs[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('img', { name: 'Spell' })).toBeInTheDocument();
  });
  it('full variant shows Spell | QA System and the tagline', () => {
    render(<SpellLogo tagline />);
    expect(screen.getByText("Spell")).toBeInTheDocument();
    expect(screen.getByText('QA System')).toBeInTheDocument();
    expect(screen.getByText('Supplier Quality Intelligence')).toBeInTheDocument();
    expect(screen.getByText('Spell')).toHaveAttribute('dir', 'ltr');
  });
  it('the login page shows the logo', () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthContext.Provider value={{ user: null, signIn: () => undefined, signOut: () => undefined, loading: false }}>
          <MemoryRouter><LoginPage /></MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );
    expect(container.querySelectorAll('svg linearGradient').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Spell').length).toBeGreaterThanOrEqual(1);
  });
});
