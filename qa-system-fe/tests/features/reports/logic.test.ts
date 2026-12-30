import { describe, expect, it } from 'vitest';
import { EXPIRY_WINDOWS, flaggedLots, incompleteLots, mostMissing, rankSuppliers, windowOptions } from '@/features/reports/logic';
import { buildLots, buildSupplierStats } from '@/features/suppliers/stats';
import type { Supplier } from '@/domain/schemas';
import { adwia, mkLot } from '../../domain/fixtures';

const full = { delivery: 'ON_TIME', price: 'LOWER', quantity: 'GOOD', quality: 'PASS' };
const sup = (id: string, name: string): Supplier => ({ id, erpCode: null, name, street: null, city: null, country: null, inErpMaster: false, active: true });
const suppliers = [sup('s1', 'Alpha'), sup('s2', 'Beta'), sup('s3', 'Gamma')];
const lots = buildLots(
  [
    mkLot({ id: 'a', serial: 1, supplierId: 's1', scores: full }),
    mkLot({ id: 'b', serial: 2, supplierId: 's2' }),
    mkLot({ id: 'c', serial: 3, supplierId: 's2', decision: 'REJECT', scores: { delivery: null, price: null, quantity: null, quality: 'FAIL' } }),
    mkLot({ id: 'd', serial: 4, supplierId: 's2', decision: 'HOLD', scores: { delivery: null, price: null, quantity: null, quality: null } }),
  ],
  adwia,
  '2026-12-30',
);

describe('report logic (BR-014)', () => {
  it('rejects and holds report lists rejects and unscored lots, newest first, with kind filter', () => {
    expect(flaggedLots(lots, '').map((l) => l.c.id)).toEqual(['d', 'c']);
    expect(flaggedLots(lots, 'reject').map((l) => l.c.id)).toEqual(['c']);
    expect(flaggedLots(lots, 'hold').map((l) => l.c.id)).toEqual(['d']);
  });

  it('QA-10: supplier ranking sorts by average descending, skips suppliers without lots, 1-based rank', () => {
    const ranked = rankSuppliers(buildSupplierStats(suppliers, lots, adwia));
    expect(ranked.map((s) => [s.rank, s.supplier.id])).toEqual([[1, 's1'], [2, 's2']]);
    expect(ranked[0]!.average).toBe(100);
    expect(ranked[1]!.average).toBeCloseTo(50 / 3, 5);
    expect(ranked[1]!.rejects).toBe(1);
  });

  it('QA-13: incomplete report lists lots with missing criteria and the most missing criterion', () => {
    const inc = incompleteLots(lots);
    expect(inc.map((l) => l.c.id)).toEqual(['d', 'c', 'b']);
    expect(inc.find((l) => l.c.id === 'b')!.missing).toEqual(['delivery', 'price', 'quantity']);
    expect(inc.find((l) => l.c.id === 'd')!.missing).toEqual(['delivery', 'price', 'quantity', 'quality']);
    expect(mostMissing(inc)).toEqual({ key: 'delivery', count: 3 });
    expect(mostMissing([])).toBeNull();
  });

  it('QA-9: window options include the company default once, ascending', () => {
    expect(windowOptions(180)).toEqual([...EXPIRY_WINDOWS]);
    expect(windowOptions(120)).toEqual([30, 60, 90, 120, 180, 365]);
  });
});
