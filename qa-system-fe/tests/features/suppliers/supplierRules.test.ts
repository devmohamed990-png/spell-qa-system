import { describe, expect, it } from 'vitest';
import { nameError, newSupplierId, toSupplier } from '@/features/suppliers/supplierRules';
import { canDeleteSupplier } from '@/domain/consignmentRules';
import type { Supplier } from '@/domain/schemas';

const s = (over: Partial<Supplier>): Supplier => ({ id: 'sup-1', erpCode: '1', name: 'Acme Ltd', street: null, city: null, country: null, inErpMaster: true, active: true, ...over });
const blank = { name: '', erpCode: '', street: '', city: '', country: '' };

describe('supplier rules', () => {
  it('QA-17: name is required and unique ignoring case and extra spaces', () => {
    const all = [s({})];
    expect(nameError('  ', all)).toBe('required');
    expect(nameError(' acme   LTD ', all)).toBe('taken');
    expect(nameError('Acme Ltd', all, 'sup-1')).toBeNull();
    expect(nameError('Other', all)).toBeNull();
  });

  it('QA-17: a supplier without ERP code is flagged not in ERP master; with a code it is in the master', () => {
    const none = toSupplier({ ...blank, name: ' New  Co ' }, []);
    expect(none).toMatchObject({ name: 'New Co', erpCode: null, inErpMaster: false, active: true });
    expect(toSupplier({ ...blank, name: 'X', erpCode: ' 77 ' }, [])).toMatchObject({ erpCode: '77', inErpMaster: true, id: 'sup-77' });
  });

  it('keeps the master flag when the ERP code is unchanged and updates it when changed', () => {
    const base = s({ erpCode: null, inErpMaster: false });
    expect(toSupplier({ ...blank, name: 'Acme Ltd' }, [base], base).inErpMaster).toBe(false);
    expect(toSupplier({ ...blank, name: 'Acme Ltd', erpCode: '9' }, [base], base).inErpMaster).toBe(true);
  });

  it('generated ids never collide', () => {
    expect(newSupplierId([s({ id: 'sup-1' })], '1')).not.toBe('sup-1');
  });

  it('QA-18: a supplier with consignments cannot be deleted', () => {
    expect(canDeleteSupplier('sup-1', [{ supplierId: 'sup-1' }])).toBe(false);
    expect(canDeleteSupplier('sup-1', [{ supplierId: 'sup-2' }])).toBe(true);
  });
});
