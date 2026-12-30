// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_THEME, ThemeProvider, useTheme } from '@/app/theme';

function Probe() {
  const { theme, resolved, setTheme } = useTheme();
  return (
    <div>
      <p data-testid="choice">{theme}</p>
      <p data-testid="resolved">{resolved}</p>
      <button onClick={() => setTheme('system')}>system</button>
    </div>
  );
}
const mount = () => render(<ThemeProvider><Probe /></ThemeProvider>);

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.classList.remove('dark');
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
});

describe('default theme', () => {
  it('is midnight with no stored value, and sets the dark class', () => {
    mount();
    expect(DEFAULT_THEME).toBe('midnight');
    expect(screen.getByTestId('choice')).toHaveTextContent('midnight');
    expect(document.documentElement.dataset.theme).toBe('midnight');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
  it('an invalid stored value falls back to midnight', () => {
    localStorage.setItem('qa.theme', 'banana');
    mount();
    expect(screen.getByTestId('resolved')).toHaveTextContent('midnight');
  });
  it('a stored light stays light', () => {
    localStorage.setItem('qa.theme', 'light');
    mount();
    expect(screen.getByTestId('resolved')).toHaveTextContent('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
  it('a stored system stays system (and follows the OS)', () => {
    localStorage.setItem('qa.theme', 'system');
    mount();
    expect(screen.getByTestId('choice')).toHaveTextContent('system');
    expect(screen.getByTestId('resolved')).toHaveTextContent('light');
  });
  it('choosing system is remembered', () => {
    mount();
    act(() => screen.getByRole('button', { name: 'system' }).click());
    expect(localStorage.getItem('qa.theme')).toBe('system');
  });
});
