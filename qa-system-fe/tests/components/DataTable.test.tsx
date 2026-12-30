// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { DataTable, type Column } from '@/components/ui';

interface Row { id: string; name: string; score: number | null }
const rows: Row[] = [
  { id: '1', name: 'Charlie', score: 80 },
  { id: '2', name: 'alpha', score: null },
  { id: '3', name: 'Bravo', score: 95 },
];
const columns: Column<Row>[] = [
  { key: 'name', header: 'Name', cell: (r) => r.name, sortValue: (r) => r.name },
  { key: 'score', header: 'Score', numeric: true, cell: (r) => r.score ?? '-', sortValue: (r) => r.score },
];
const names = () => screen.getAllByRole('row').slice(1).map((tr) => within(tr).getAllByRole('cell')[0]!.textContent);

describe('DataTable', () => {
  it('sorts ascending, descending, then resets; empty values stay last', async () => {
    const user = userEvent.setup();
    render(<DataTable caption="t" columns={columns} rows={rows} rowKey={(r) => r.id} />);
    expect(names()).toEqual(['Charlie', 'alpha', 'Bravo']);
    await user.click(screen.getByRole('button', { name: /Name/ }));
    expect(names()).toEqual(['alpha', 'Bravo', 'Charlie']);
    await user.click(screen.getByRole('button', { name: /Name/ }));
    expect(names()).toEqual(['Charlie', 'Bravo', 'alpha']);
    await user.click(screen.getByRole('button', { name: /Score/ }));
    expect(names()).toEqual(['Charlie', 'Bravo', 'alpha']);
    await user.click(screen.getByRole('button', { name: /Score/ }));
    expect(names()).toEqual(['Bravo', 'Charlie', 'alpha']);
  });

  it('marks aria-sort and handles row click and empty state', async () => {
    const user = userEvent.setup();
    const onRow = vi.fn();
    const { rerender } = render(<DataTable caption="t" columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={onRow} />);
    await user.click(screen.getByText('Bravo'));
    expect(onRow).toHaveBeenCalledWith(rows[2]);
    await user.click(screen.getByRole('button', { name: /Name/ }));
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    rerender(<DataTable caption="t" columns={columns} rows={[]} rowKey={(r) => r.id} />);
    expect(screen.getByText('Nothing to show')).toBeInTheDocument();
  });
});
