import { isSupplierNameTaken, normName } from '@/domain/consignmentRules';
import type { Supplier } from '@/domain/schemas';

export interface SupplierFormValues {
  name: string;
  erpCode: string;
  street: string;
  city: string;
  country: string;
}

const clean = (s: string): string | null => {
  const v = s.replace(/\s+/g, ' ').trim();
  return v === '' ? null : v;
};

export const toFormValues = (s?: Supplier): SupplierFormValues => ({
  name: s?.name ?? '',
  erpCode: s?.erpCode ?? '',
  street: s?.street ?? '',
  city: s?.city ?? '',
  country: s?.country ?? '',
});

/** QA-17: the name is required and unique within the company; returns an error key or null. */
export function nameError(name: string, suppliers: Supplier[], ignoreId?: string): 'required' | 'taken' | null {
  if (!normName(name)) return 'required';
  return isSupplierNameTaken(suppliers, name, ignoreId) ? 'taken' : null;
}

/** Unique id: `sup-<erp code>` when there is one, else a random suffix. */
export function newSupplierId(existing: Supplier[], erpCode: string | null): string {
  const slug = erpCode ? erpCode.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '';
  const ids = new Set(existing.map((s) => s.id));
  let id = slug ? `sup-${slug}` : `sup-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  while (ids.has(id)) id = `${id}-${Math.random().toString(36).slice(2, 4)}`;
  return id;
}

/** Builds the supplier to save. A supplier is "in the ERP master" when it carries an ERP code (QA-17). */
export function toSupplier(values: SupplierFormValues, existing: Supplier[], base?: Supplier): Supplier {
  const erpCode = clean(values.erpCode);
  const common = {
    name: values.name.replace(/\s+/g, ' ').trim(),
    erpCode,
    street: clean(values.street),
    city: clean(values.city),
    country: clean(values.country),
  };
  if (base) return { ...base, ...common, inErpMaster: erpCode === (base.erpCode ?? null) ? base.inErpMaster : erpCode !== null };
  return { id: newSupplierId(existing, erpCode), ...common, inErpMaster: erpCode !== null, active: true };
}
