// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { SupplierForm } from '@/features/suppliers/SupplierForm';
import { SupplierActions } from '@/features/suppliers/SupplierActions';
import type { Supplier } from '@/domain/schemas';

const existing: Supplier = { id: 'sup-1', erpCode: '100', name: 'Acme Ltd', street: null, city: 'Cairo', country: 'Egypt', inErpMaster: true, active: true };

describe('SupplierForm (QA-17)', () => {
  it('QA-17: rejects a duplicate name (case and space insensitive) and does not submit', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SupplierForm open onClose={() => {}} suppliers={[existing]} onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText(/^Name/), '  ACME   ltd ');
    await user.click(screen.getByRole('button', { name: 'Add supplier' }));
    expect(await screen.findByText(/already exists/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('QA-17: requires a name', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SupplierForm open onClose={() => {}} suppliers={[existing]} onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: 'Add supplier' }));
    expect(await screen.findByText('Enter the supplier name.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits a unique supplier with the typed fields', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SupplierForm open onClose={() => {}} suppliers={[existing]} onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText(/^Name/), 'Beta Chemicals');
    await user.type(screen.getByLabelText('ERP code'), 'B-7');
    await user.type(screen.getByLabelText('City'), 'Dubai');
    await user.click(screen.getByRole('button', { name: 'Add supplier' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ name: 'Beta Chemicals', erpCode: 'B-7', city: 'Dubai' });
  });

  it('QA-17: editing may keep the supplier own name', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SupplierForm open onClose={() => {}} supplier={existing} suppliers={[existing]} onSubmit={onSubmit} />);
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Acme Ltd');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });
});

describe('SupplierActions (QA-18)', () => {
  const noop = () => {};
  it('QA-18: a supplier with consignments cannot be deleted, only deactivated', async () => {
    const user = userEvent.setup();
    const onSetActive = vi.fn();
    const onDelete = vi.fn();
    render(<SupplierActions supplier={existing} consignments={[{ supplierId: 'sup-1' }]} onEdit={noop} onSetActive={onSetActive} onDelete={onDelete} />);
    expect(screen.getByRole('button', { name: /Delete/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    await user.click(screen.getAllByRole('button', { name: 'Deactivate' }).at(-1)!);
    expect(onSetActive).toHaveBeenCalledWith(false);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('QA-18: a supplier without consignments can be deleted after confirmation', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<SupplierActions supplier={existing} consignments={[]} onEdit={noop} onSetActive={noop} onDelete={onDelete} />);
    const del = screen.getByRole('button', { name: /Delete/ });
    expect(del).toBeEnabled();
    await user.click(del);
    const confirm = screen.getAllByRole('button', { name: 'Delete' }).at(-1)!;
    await user.click(confirm);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('an inactive supplier shows Activate', async () => {
    const user = userEvent.setup();
    const onSetActive = vi.fn();
    render(<SupplierActions supplier={{ ...existing, active: false }} consignments={[{ supplierId: 'sup-1' }]} onEdit={noop} onSetActive={onSetActive} onDelete={noop} />);
    await user.click(screen.getByRole('button', { name: 'Activate' }));
    expect(onSetActive).toHaveBeenCalledWith(true);
  });
});
