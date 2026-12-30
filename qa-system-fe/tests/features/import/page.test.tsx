// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { adwia, adwiaSuppliers, mkLot } from '../../domain/fixtures';
import { renderFeature, userWith } from '../settings/harness';

const hooks = vi.hoisted(() => ({ importRows: vi.fn() }));
const q = (data: unknown) => ({ data, isPending: false, isError: false, error: null, refetch: vi.fn() });
vi.mock('@/data/hooks', () => ({
  useCompany: () => q(adwia),
  useConsignments: () => q([mkLot({ qcNo: 'R 5/26' })]),
  useSuppliers: () => q(adwiaSuppliers),
  useImportRows: () => ({ mutateAsync: hooks.importRows, isPending: false }),
}));

const supplier = adwiaSuppliers[0]!.name;
const csv = [
  'S.No,QC.No.,RM Code,RM Name,Supplier/Brokers Name,Mfg. Date,Exp. Date,Decision',
  `1,R 40/26,11000001,Gabapentin,${supplier},01/01/2026,01/01/2028,Conform`,
  `2,R 5/26,11000002,Duplicate lot,${supplier},01/01/2026,01/01/2028,Conform`,
  `3,R 41/26,11000003,New supplier lot,Fresh Chemicals Ltd,01/01/2026,01/01/2028,Reject`,
  `4,oops,11000004,Bad number,${supplier},01/01/2026,01/01/2028,Conform`,
].join('\n');

beforeEach(() => hooks.importRows.mockReset().mockResolvedValue({ created: 2, suppliersCreated: 1 }));

async function open(user = userWith('QA_MANAGER')) {
  const { routes } = await import('@/features/import/routes');
  renderFeature(routes, { path: '/c/adwia/import', mount: '/c/:companyId/import/*', user });
}
const next = () => fireEvent.click(screen.getByRole('button', { name: /^Next/ }));

describe('QA-24: import wizard', () => {
  it('uploads a CSV, auto-maps columns, maps decisions, shows row errors and imports only valid rows', async () => {
    await open();
    fireEvent.change(await screen.findByTestId('import-file'), { target: { files: [new File([csv], 'lots.csv', { type: 'text/csv' })] } });
    expect(await screen.findByTestId('header-row')).toHaveValue(1); // sheet step, header detected
    next();
    const qcRow = await screen.findByTestId('map-qcNo');
    expect(within(qcRow).getByRole('combobox')).toHaveDisplayValue('QC.No.');
    expect(within(screen.getByTestId('map-supplier')).getByRole('combobox')).toHaveDisplayValue('Supplier/Brokers Name');
    expect(screen.queryByTestId('missing-required')).toBeNull();
    next();
    // decisions step: Conform and Reject are matched to the template
    expect(within(await screen.findByTestId('decision-Conform')).getByRole('combobox')).toHaveDisplayValue('Conform');
    next();
    // preview
    expect(await screen.findByTestId('valid-count')).toHaveTextContent('2');
    expect(screen.getByTestId('error-count')).toHaveTextContent('2');
    expect(screen.getByTestId('row-errors-3')).toHaveTextContent(/QC number already exists/); // line 3 = sheet line of the duplicate
    expect(screen.getByTestId('row-errors-5')).toHaveTextContent(/does not follow the company pattern/);
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 rows' }));
    await waitFor(() => expect(hooks.importRows).toHaveBeenCalledTimes(1));
    const arg = hooks.importRows.mock.calls[0]![0];
    expect(arg.consignments.map((c: { qcNo: string }) => c.qcNo)).toEqual(['R 40/26', 'R 41/26']);
    expect(arg.suppliers.map((s: { name: string }) => s.name)).toEqual(['Fresh Chemicals Ltd']);
    expect(await screen.findByTestId('import-summary')).toBeInTheDocument();
    expect(screen.getByTestId('summary-created')).toHaveTextContent('2');
  });

  it('blocks Next while a required column is unmapped', async () => {
    await open();
    fireEvent.change(await screen.findByTestId('import-file'), { target: { files: [new File(['A,B\n1,2'], 'x.csv', { type: 'text/csv' })] } });
    await screen.findByTestId('header-row');
    next();
    expect(await screen.findByTestId('missing-required')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Next/ })).toBeDisabled();
  });

  it('rejects unsupported files with a message', async () => {
    await open();
    fireEvent.change(await screen.findByTestId('import-file'), { target: { files: [new File(['x'], 'notes.pdf')] } });
    expect(await screen.findByText('Only XLSX and CSV files are supported.')).toBeInTheDocument();
  });

  it('suppliers-only mode imports suppliers without consignments', async () => {
    await open();
    fireEvent.click(await screen.findByLabelText(/Suppliers only/));
    fireEvent.change(screen.getByTestId('import-file'), { target: { files: [new File(['Supplier Name,Country\nNew Co,Egypt'], 's.csv', { type: 'text/csv' })] } });
    await screen.findByTestId('header-row');
    next();
    await screen.findByTestId('map-name');
    next();
    expect(await screen.findByTestId('valid-count')).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    await waitFor(() => expect(hooks.importRows).toHaveBeenCalled());
    const arg = hooks.importRows.mock.calls[0]![0];
    expect(arg.consignments).toEqual([]);
    expect(arg.suppliers[0]).toMatchObject({ name: 'New Co', country: 'Egypt' });
  });
});
