import { describe, expect, it } from 'vitest';
import { bandFor, performance } from '../../src/domain/classification';
import { isComplete, maxPoints, percent, pointsFor, resolveScores, lockedCriterion } from '../../src/domain/scoring';
import { adwiaT, novaT, mkLot, novaConsignments, nova } from './fixtures';

describe('QA-4 / R-4: ADWIA template', () => {
  it('has exactly the FQA-P-050/03 options and points', () => {
    const pts = Object.fromEntries(adwiaT.criteria.map((c) => [c.key, [c.weight, c.options.map((o) => o.points)]]));
    expect(pts).toEqual({
      delivery: [25, [25, 20, 15, 10, 0]], price: [10, [10, 5, 0]], quantity: [15, [15, 10, 5]], quality: [50, [50, 0]],
    });
    expect(maxPoints(adwiaT)).toBe(100);
  });
});

describe('QA-3 / R-3: decision link', () => {
  const blank = { delivery: null, price: null, quantity: null, quality: null };
  it('Conform sets Quality 50, Reject 0, Hold leaves it unscored', () => {
    expect(pointsFor(adwiaT, blank, 'CONFORM')).toBe(50);
    expect(pointsFor(adwiaT, blank, 'REJECT')).toBe(0);
    expect(resolveScores(adwiaT, 'REJECT', blank).quality).toBe('FAIL');
    expect(resolveScores(adwiaT, 'HOLD', { ...blank, quality: 'PASS' }).quality).toBeNull();
    expect(lockedCriterion(adwiaT, 'CONFORM')).toBe('quality');
  });
  it('a decision without link locks nothing (Nova quarantine)', () => {
    expect(lockedCriterion(novaT, 'QUARANTINE')).toBeNull();
  });
});

describe('QA-5 / R-5: points, percent, completeness', () => {
  it('ADWIA full score is 100 points and complete', () => {
    const s = { delivery: 'ON_TIME', price: 'LOWER', quantity: 'GOOD', quality: 'PASS' };
    expect(pointsFor(adwiaT, s, 'CONFORM')).toBe(100);
    expect(percent(adwiaT, 100)).toBe(100);
    expect(isComplete(adwiaT, s, 'CONFORM')).toBe(true);
  });
  it('ADWIA quality-only lot is 50 % and incomplete', () => {
    const s = { delivery: null, price: null, quantity: null, quality: 'PASS' };
    expect(percent(adwiaT, pointsFor(adwiaT, s, 'CONFORM'))).toBe(50);
    expect(isComplete(adwiaT, s, 'CONFORM')).toBe(false);
  });
  it('Nova template has 5 criteria and its own maximum', () => {
    expect(novaT.criteria).toHaveLength(5);
    expect(maxPoints(novaT)).toBe(100);
    const s = { quality: 'ACCEPTABLE', delivery: 'LATE', documentation: 'COMPLETE', packaging: 'INTACT', service: 'SLOW' };
    expect(pointsFor(novaT, s, 'CONDITIONAL')).toBe(25 + 10 + 15 + 15 + 4);
    expect(isComplete(novaT, s, 'CONDITIONAL')).toBe(true);
  });
});

describe('QA-11 / R-7: bands', () => {
  it('80 is Accepted, 79.99 Conditional, 60 Conditional, 59.99 Rejected', () => {
    expect(bandFor(adwiaT, 80)?.key).toBe('ACCEPTED');
    expect(bandFor(adwiaT, 79.99)?.key).toBe('CONDITIONAL');
    expect(bandFor(adwiaT, 60)?.key).toBe('CONDITIONAL');
    expect(bandFor(adwiaT, 59.99)?.key).toBe('REJECTED');
    expect(bandFor(adwiaT, null)).toBeNull();
  });
  it('Nova bands differ (90 Preferred)', () => {
    expect(bandFor(novaT, 90)?.key).toBe('PREFERRED');
    expect(bandFor(novaT, 74.9)?.key).toBe('WATCH');
  });
});

describe('QA-10 / R-6, QA-12 / R-8, QA-13: performance', () => {
  const lots = [
    mkLot({ id: 'a', supplierId: 's1', rmCode: '11' }),
    mkLot({ id: 'b', supplierId: 's1', rmCode: '12', decision: 'REJECT', scores: { delivery: null, price: null, quantity: null, quality: 'FAIL' } }),
    mkLot({ id: 'c', supplierId: 's1', rmCode: '11', decision: 'HOLD', scores: { delivery: null, price: null, quantity: null, quality: null }, mfgDate: '2026-06-01' }),
    mkLot({ id: 'd', supplierId: 's2' }),
  ];
  const f = () => adwiaT;
  it('averages the percents of the supplier lots; Hold counts 0 by default', () => {
    const r = performance(lots, { supplierId: 's1', includeUnscored: true }, f, adwiaT);
    expect(r.batches).toBe(3);
    expect(r.sumPercent).toBe(50);
    expect(r.average).toBeCloseTo(16.67, 1);
    expect(r.band?.key).toBe('REJECTED');
    expect(r.incompleteCount).toBe(3);
    expect(r.linkedOnlyAverage).toBeCloseTo(33.33, 1);
  });
  it('excludes unscored decisions when the option is off', () => {
    const r = performance(lots, { supplierId: 's1', includeUnscored: false }, f, adwiaT);
    expect(r.batches).toBe(2);
    expect(r.average).toBe(25);
  });
  it('filters by RM code and period; empty set has no band', () => {
    expect(performance(lots, { supplierId: 's1', rmCode: '11', includeUnscored: true }, f, adwiaT).batches).toBe(2);
    expect(performance(lots, { supplierId: 's1', periodFrom: '2026-05-01', includeUnscored: true }, f, adwiaT).batches).toBe(1);
    const none = performance(lots, { supplierId: 'zz', includeUnscored: true }, f, adwiaT);
    expect(none.average).toBeNull();
    expect(none.band).toBeNull();
  });
  it('works on the Nova seed with its own template', () => {
    const sid = novaConsignments[0]!.supplierId;
    const r = performance(novaConsignments, { supplierId: sid, includeUnscored: true }, () => novaT, novaT);
    expect(r.batches).toBeGreaterThan(0);
    expect(r.average).toBeGreaterThan(0);
    expect(nova.templates[0]?.bands).toHaveLength(4);
  });
});
