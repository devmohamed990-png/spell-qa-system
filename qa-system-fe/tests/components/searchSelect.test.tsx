// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { MultiSelect, normalizeText, SearchSelect } from '@/components/ui/SearchSelect';

const OPTIONS = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta'].map((l) => ({ value: l.toLowerCase(), label: l, hint: l === 'Zeta' ? 'last-but-one' : undefined }));

function Single() {
  const [v, setV] = useState<string | null>(null);
  return <SearchSelect aria-label="Letter" options={OPTIONS} value={v} onChange={setV} clearable placeholder="Pick" />;
}
function Multi() {
  const [v, setV] = useState<string[]>([]);
  return <MultiSelect aria-label="Letters" options={OPTIONS} value={v} onChange={setV} />;
}

describe('SearchSelect (same behaviour as the Employee Portal and HR System ones)', () => {
  it('searches inside the panel, shows a result count, picks and clears', async () => {
    render(<Single />);
    fireEvent.click(screen.getByRole('button', { name: 'Letter' }));
    const list = within(await screen.findByRole('listbox'));
    expect(list.getAllByRole('option')).toHaveLength(7);
    expect(screen.getByText('7 results')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'last-but' } });
    expect(list.getAllByRole('option')).toHaveLength(1);
    fireEvent.click(list.getByRole('option', { name: /Zeta/ }));
    expect(screen.getByRole('button', { name: 'Letter: Zeta' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('button', { name: 'Letter' })).toBeInTheDocument();
  });

  it('keyboard: arrows move, Enter picks', async () => {
    render(<Single />);
    fireEvent.click(screen.getByRole('button', { name: 'Letter' }));
    const input = await screen.findByRole('combobox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByRole('button', { name: 'Letter: Beta' })).toBeInTheDocument();
  });

  it('MultiSelect has checkboxes and Select all for the current matches', async () => {
    render(<Multi />);
    fireEvent.click(screen.getByRole('button', { name: 'Letters' }));
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'eta' } });
    fireEvent.click(screen.getByRole('option', { name: 'Select all results' }));
    expect(screen.getAllByText('3 selected').length).toBeGreaterThan(0); // Beta, Zeta, Eta
  });

  it('matching ignores case, accents and Arabic letter variants', () => {
    expect(normalizeText('Éta')).toBe('eta');
    expect(normalizeText('أحمد')).toBe(normalizeText('احمد'));
    expect(normalizeText('مدرسة')).toBe(normalizeText('مدرسه'));
  });
});
