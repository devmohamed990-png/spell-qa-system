import { describe, expect, it } from 'vitest';
import { computeDashboard } from '@/features/dashboard/analytics';
import { buildLots, buildSupplierStats, expiryBuckets } from '@/features/suppliers/stats';
import type { Supplier } from '@/domain/schemas';
import { adwia, adwiaT, mkLot } from '../../domain/fixtures';

const TODAY = '2026-12-30';
const full = { delivery: 'ON_TIME', price: 'LOWER', quantity: 'GOOD', quality: 'PASS' };
const sup = (id: string, name: string, country: string): Supplier => ({ id, erpCode: id, name, street: null, city: null, country, inErpMaster: true, active: true });
const suppliers = [sup('s1', 'Alpha', 'India'), sup('s2', 'Beta', 'China'), sup('s3', 'Gamma', 'India')];
const consignments = [
  mkLot({ id: 'a', serial: 1, qcNo: 'R 1/26', supplierId: 's1', scores: full, expDate: '2030-01-01' }),
  mkLot({ id: 'b', serial: 2, qcNo: 'R 2/26', supplierId: 's1', expDate: '2027-03-01', rmCode: '12000000' }),
  mkLot({ id: 'c', serial: 3, qcNo: 'R 3/26', supplierId: 's2', decision: 'REJECT', scores: { delivery: null, price: null, quantity: null, quality: 'FAIL' }, expDate: '2026-11-01', rmCode: 'ZZ1' }),
  mkLot({ id: 'd', serial: 4, qcNo: 'R 4/26', supplierId: 's2', decision: 'HOLD', scores: { delivery: null, price: null, quantity: null, quality: null }, expDate: null }),
];
const lots = buildLots(consignments, adwia, TODAY);
const stats = buildSupplierStats(suppliers, lots, adwia);
const dash = computeDashboard(lots, stats, adwia, adwiaT, TODAY);

describe('dashboard KPIs (F6, QA-12, QA-13)', () => {
  it('QA-12 / QA-13: counts lots, conform rate, rejects, unscored, incomplete and average', () => {
    expect(dash.totals.lots).toBe(4);
    expect(dash.totals.conform).toBe(2);
    expect(dash.totals.conformRate).toBe(50);
    expect(dash.totals.rejects).toBe(1);
    expect(dash.totals.unscored).toBe(1);
    expect(dash.totals.incomplete).toBe(3);
    expect(dash.totals.incompleteShare).toBe(75);
    expect(dash.totals.avgPercent).toBe(37.5);
    expect(dash.totals.suppliersEvaluated).toBe(2);
  });

  it('empty register gives null rates, not NaN', () => {
    const empty = computeDashboard([], buildSupplierStats(suppliers, [], adwia), adwia, adwiaT, TODAY);
    expect(empty.totals.conformRate).toBeNull();
    expect(empty.totals.avgPercent).toBeNull();
    expect(empty.totals.suppliersEvaluated).toBe(0);
    expect(empty.monthly).toEqual([]);
  });

  it('QA-10 / QA-11: per-supplier average and band come from the domain, inclusive bounds', () => {
    const s1 = stats.find((s) => s.supplier.id === 's1')!;
    expect(s1.average).toBe(75);
    expect(s1.band?.key).toBe('CONDITIONAL');
    expect(stats.find((s) => s.supplier.id === 's2')!.band?.key).toBe('REJECTED');
    expect(stats.find((s) => s.supplier.id === 's3')!.band).toBeNull();
  });

  it('band split counts suppliers with lots per template band (not-rated suppliers excluded)', () => {
    expect(dash.bandSplit.map((b) => [b.key, b.value])).toEqual([['ACCEPTED', 0], ['CONDITIONAL', 1], ['REJECTED', 1]]);
    expect(dash.lowestBandSuppliers.map((s) => s.supplier.id)).toEqual(['s2']);
  });

  it('decision split follows the template decisions', () => {
    expect(dash.decisionSplit.map((d) => [d.key, d.value])).toEqual([['CONFORM', 2], ['REJECT', 1], ['HOLD', 1]]);
  });

  it('top suppliers, origins, material types and months', () => {
    expect(dash.topSuppliers.map((s) => [s.name, s.total])).toEqual([['Alpha', 2], ['Beta', 2]]);
    expect(dash.origins).toEqual([{ name: 'China', value: 1 }, { name: 'India', value: 1 }]);
    expect(dash.materialTypes).toEqual([{ type: 'API', value: 2 }, { type: 'EXCIPIENT', value: 1 }, { type: 'OTHER', value: 1 }]);
    expect(dash.monthly).toEqual([{ month: '2026-01', lots: 4, rejects: 1 }]);
    expect(dash.recentFlagged.map((l) => l.c.id)).toEqual(['d', 'c']);
  });
});

describe('expiry buckets (QA-9)', () => {
  it('QA-9: past = expired, within the company window = expiring, else ok; missing date = unknown', () => {
    const b = expiryBuckets(lots, TODAY, adwia.expiryWarningDays);
    expect(b.expired.map((l) => l.c.id)).toEqual(['c']);
    expect(b.expiring.map((l) => l.c.id)).toEqual(['b']);
    expect(b.ok.map((l) => l.c.id)).toEqual(['a']);
    expect(b.unknown.map((l) => l.c.id)).toEqual(['d']);
  });

  it('QA-9: a smaller window moves lots out of expiring; the boundary day is inclusive', () => {
    expect(expiryBuckets(lots, TODAY, 30).expiring).toHaveLength(0);
    const day = lots.find((l) => l.c.id === 'b')!.daysLeft!;
    expect(expiryBuckets(lots, TODAY, day).expiring).toHaveLength(1);
    expect(expiryBuckets(lots, TODAY, day - 1).expiring).toHaveLength(0);
  });
});

describe('country names are compared case-insensitively', () => {
  it('"China", "CHINA" and " china " count as one country with the most frequent spelling', () => {
    const sups = [sup('s1', 'A', 'China'), sup('s2', 'B', 'CHINA'), sup('s3', 'C', ' china '), sup('s4', 'D', 'China'), sup('s5', 'E', 'India')];
    const cons = sups.map((s, i) => mkLot({ id: `x${i}`, serial: i + 1, qcNo: `R ${i + 1}/26`, supplierId: s.id, scores: full }));
    const l = buildLots(cons, adwia, TODAY);
    const d = computeDashboard(l, buildSupplierStats(sups, l, adwia), adwia, adwiaT, TODAY);
    expect(d.origins).toEqual([{ name: 'China', value: 4 }, { name: 'India', value: 1 }]);
    expect(d.originLots.map((o) => [o.name, o.lots])).toEqual([['China', 4], ['India', 1]]);
  });
  it('canonicalCountries prefers mixed case on a tie', async () => {
    const { canonicalCountries, countryKey } = await import('@/features/dashboard/countries');
    expect(canonicalCountries(['CHINA', 'China']).get('china')).toBe('China');
    expect(countryKey('  United   Kingdom ')).toBe('united kingdom');
  });
});
