import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { pointsFor } from '../../src/domain/scoring';
import { PHARMA_RM_STANDARD_100 } from '../../src/domain/templates/library';
import { adwia, adwiaConsignments, adwiaSuppliers, adwiaT } from './fixtures';

describe('QA-25: ADWIA seed integrity', () => {
  it('500 lots: 490 Conform, 9 Reject, 1 Hold (R 393/26, serial 500)', () => {
    const count = (k: string) => adwiaConsignments.filter((c) => c.decision === k).length;
    expect(adwiaConsignments).toHaveLength(500);
    expect([count('CONFORM'), count('REJECT'), count('HOLD')]).toEqual([490, 9, 1]);
    const hold = adwiaConsignments.find((c) => c.decision === 'HOLD')!;
    expect(hold.qcNo).toBe('R 393/26');
    expect(hold.serial).toBe(500);
    expect(hold.mfgDate).toBeNull();
    expect(new Set(adwiaConsignments.map((c) => c.qcNo)).size).toBe(500);
  });
  it('score sum equals the workbook QC Point column (24500)', () => {
    const sum = adwiaConsignments.reduce((s, c) => s + pointsFor(adwiaT, c.scores, c.decision), 0);
    expect(sum).toBe(24500);
  });
  it('364 ERP suppliers + register-only, 192 materials, 17 repeat groups', () => {
    expect(adwiaSuppliers.filter((s) => s.inErpMaster)).toHaveLength(364);
    expect(adwiaSuppliers.some((s) => !s.inErpMaster)).toBe(true);
    expect(new Set(adwiaConsignments.map((c) => `${c.rmCode}|${c.rmName}`)).size).toBe(192);
    const groups = JSON.parse(fs.readFileSync('data/seed/adwia/repeat-groups.json', 'utf8')).items;
    expect(groups).toHaveLength(17);
    const ids = new Set(adwiaSuppliers.map((s) => s.id));
    expect(adwiaConsignments.every((c) => ids.has(c.supplierId))).toBe(true);
  });
  it('QA-6: SAP batch is text and 0 means unknown; forms and template match FQA-P-050', () => {
    expect(adwiaConsignments.find((c) => c.serial === 1)!.sapBatchNo).toBe('0101260267');
    expect(adwiaConsignments.find((c) => c.serial === 498)!.sapBatchNo).toBeNull();
    expect(adwia.forms.consignment).toMatchObject({ code: 'FQA-P-050/03', issueNo: '12', issueDate: '2026-10-01' });
    expect(adwia.forms.performance.code).toBe('FQA-P-050/04');
    expect(adwia.templates[0]).toEqual(PHARMA_RM_STANDARD_100);
  });
});
