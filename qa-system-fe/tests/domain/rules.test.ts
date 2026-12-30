import { describe, expect, it } from 'vitest';
import { formatQcNo, isQcNoTaken, matchesPattern, nextQcNo, parseQcNo } from '../../src/domain/qcNumber';
import { materialTypeFor } from '../../src/domain/materialType';
import { expiryStatus } from '../../src/domain/expiry';
import { validateConsignment, nextSerial, canDeleteSupplier, isSupplierNameTaken } from '../../src/domain/consignmentRules';
import { applyTemplateEdit, validateTemplate } from '../../src/domain/templateValidation';
import { BLANK, PHARMA_RM_STANDARD_100 } from '../../src/domain/templates/library';
import { consignmentSchema, companySchema } from '../../src/domain/schemas';
import { contrastWithWhite, DEFAULT_BRAND, resolveBrand } from '../../src/domain/color';
import { can, canAccessCompany } from '../../src/domain/permissions';
import { allowedActions, transition } from '../../src/domain/evaluationFlow';
import { adwia, adwiaConsignments, adwiaSuppliers, adwiaT, nova, mkLot } from './fixtures';
import type { AppUser, PerformanceEvaluation } from '../../src/domain/schemas';

describe('QA-1 / R-1: QC number', () => {
  const p = 'R {n}/{yy}';
  it('parses and formats per pattern', () => {
    expect(parseQcNo(p, 'R 210/26')).toEqual({ n: 210, year: 2026 });
    expect(parseQcNo(p, 'X 1/26')).toBeNull();
    expect(formatQcNo(p, 7, 2026)).toBe('R 7/26');
    expect(formatQcNo('NL-{n}/{yy}', 3, 2026)).toBe('NL-3/26');
    expect(matchesPattern('NL-{n}/{yy}', 'NL-12/26')).toBe(true);
  });
  it('detects duplicates and proposes the next free number for the year', () => {
    expect(isQcNoTaken(['R 5/26'], 'R  5/26')).toBe(true);
    expect(nextQcNo(p, ['R 5/26', 'R 210/26', 'R 400/25'], 2026)).toBe('R 211/26');
    expect(nextQcNo(p, [], 2027)).toBe('R 1/27');
  });
});

describe('QA-2 / R-2: dates', () => {
  const base = { qcNo: 'R 900/26', mfgDate: '2026-01-01', expDate: '2027-01-01', supplierId: 's', decision: 'CONFORM' };
  it('requires both dates for a new consignment and Exp after Mfg', () => {
    expect(validateConsignment({ ...base, mfgDate: null }, adwia, [], { isNew: true }).mfgDate).toBe('DATES_REQUIRED');
    expect(validateConsignment({ ...base, expDate: '2026-01-01' }, adwia, [], { isNew: true }).expDate).toBe('INVALID_DATES');
    expect(validateConsignment(base, adwia, [], { isNew: true })).toEqual({});
    expect(validateConsignment({ ...base, mfgDate: null, expDate: null }, adwia, [], { isNew: false })).toEqual({});
  });
  it('QA-1: rejects a taken QC number', () => {
    expect(validateConsignment({ ...base, qcNo: 'R 210/26' }, adwia, adwiaConsignments, { isNew: true }).qcNo).toBe('QC_NO_TAKEN');
    expect(nextSerial(adwiaConsignments)).toBe(501);
  });
});

describe('QA-7 / QA-9: material type and expiry', () => {
  it('uses the company prefixes', () => {
    expect(materialTypeFor('11000004', adwia.materialTypes)).toBe('API');
    expect(materialTypeFor('12000222', adwia.materialTypes)).toBe('EXCIPIENT');
    expect(materialTypeFor('64000042', adwia.materialTypes)).toBe('OTHER');
    expect(materialTypeFor('20000201', nova.materialTypes)).toBe('EXCIPIENT');
  });
  it('flags expired and expiring lots', () => {
    expect(expiryStatus('2026-12-01', '2026-12-30', 180)).toBe('EXPIRED');
    expect(expiryStatus('2027-03-01', '2026-12-30', 180)).toBe('EXPIRING');
    expect(expiryStatus('2028-01-01', '2026-12-30', 180)).toBe('OK');
    expect(expiryStatus(null, '2026-12-30', 180)).toBe('UNKNOWN');
  });
});

describe('QA-17 / QA-18: suppliers', () => {
  it('name unique ignoring case and spaces; supplier with lots cannot be deleted', () => {
    expect(isSupplierNameTaken(adwiaSuppliers, '  aarti   industries')).toBe(true);
    expect(isSupplierNameTaken(adwiaSuppliers, 'Brand New Ltd')).toBe(false);
    expect(canDeleteSupplier(adwiaConsignments[0]!.supplierId, adwiaConsignments)).toBe(false);
    expect(canDeleteSupplier('unused', adwiaConsignments)).toBe(true);
  });
});

describe('QA-27 / QA-22: templates', () => {
  it('library templates are valid', () => {
    expect(validateTemplate(PHARMA_RM_STANDARD_100)).toEqual([]);
    expect(validateTemplate(BLANK)).toEqual([]);
    expect(validateTemplate(adwiaT)).toEqual([]);
  });
  it('QA-27: reports invalid templates', () => {
    const t = structuredClone(BLANK);
    t.criteria[0]!.options[0]!.points = 90;
    t.bands = [{ ...t.bands[0]!, minPercent: 50 }, { ...t.bands[1]!, minPercent: 50 }];
    const codes = validateTemplate(t).map((e) => e.code);
    expect(codes).toContain('NO_FULL_OPTION');
    expect(codes).toContain('BANDS_DUPLICATE_MIN');
    expect(codes).toContain('NO_ZERO_BAND');
    expect(validateTemplate({ ...BLANK, criteria: [] }).map((e) => e.code)).toContain('NO_CRITERIA');
  });
  it('QA-22 / R-14: editing a template in use creates a new version; old lots keep theirs', () => {
    const edited = structuredClone(adwiaT);
    edited.bands[0]!.minPercent = 85;
    const next = applyTemplateEdit(adwia, edited, adwiaConsignments);
    expect(next.templates).toHaveLength(2);
    expect(next.activeTemplateVersion).toBe(2);
    expect(next.templates[0]!.bands[0]!.minPercent).toBe(80);
    expect(adwiaConsignments.every((c) => c.templateVersion === 1)).toBe(true);
  });
  it('edits in place when no lot uses the version', () => {
    const edited = structuredClone(adwiaT);
    edited.bands[0]!.minPercent = 85;
    const next = applyTemplateEdit(adwia, edited, []);
    expect(next.templates).toHaveLength(1);
    expect(next.templates[0]!.bands[0]!.minPercent).toBe(85);
  });
});

describe('schemas', () => {
  it('seed records satisfy the shared zod schemas', () => {
    expect(companySchema.safeParse(adwia).success).toBe(true);
    expect(companySchema.safeParse(nova).success).toBe(true);
    expect(adwiaConsignments.every((c) => consignmentSchema.safeParse(c).success)).toBe(true);
    expect(consignmentSchema.safeParse({ ...mkLot({}), serial: 'x' }).success).toBe(false);
  });
});

describe('QA-29: brand colour', () => {
  it('falls back to default teal below 4.5:1', () => {
    expect(contrastWithWhite('#FFFF00')).toBeLessThan(4.5);
    expect(resolveBrand('#FFFF00')).toMatchObject({ color: DEFAULT_BRAND, fallback: true });
    expect(resolveBrand('#5B3FD0').fallback).toBe(false);
    expect(resolveBrand(DEFAULT_BRAND).fallback).toBe(false);
  });
});

describe('QA-20 / QA-21: permissions', () => {
  const u = (o: Partial<AppUser>): AppUser => ({ id: 'u', name: 'n', title: '', username: 'u', active: true, platformAdmin: false, memberships: [], ...o });
  const officer = u({ memberships: [{ companyId: 'adwia', role: 'QA_OFFICER' }] });
  const viewer = u({ memberships: [{ companyId: 'adwia', role: 'VIEWER' }] });
  const mgr = u({ memberships: [{ companyId: 'nova-labs', role: 'QA_MANAGER' }] });
  it('roles map to permissions inside their company only', () => {
    expect(can(officer, 'adwia', 'consignment.manage')).toBe(true);
    expect(can(officer, 'adwia', 'evaluation.approve')).toBe(false);
    expect(can(viewer, 'adwia', 'consignment.manage')).toBe(false);
    expect(can(viewer, 'adwia', 'report.view')).toBe(true);
    expect(can(mgr, 'adwia', 'dashboard.view')).toBe(false);
    expect(can(mgr, 'nova-labs', 'settings.manage')).toBe(true);
    expect(can(mgr, 'nova-labs', 'platform.manage')).toBe(false);
    expect(can(u({ platformAdmin: true }), 'adwia', 'evaluation.approve')).toBe(true);
  });
  it('QA-21: a user cannot access a company they do not belong to', () => {
    expect(canAccessCompany(mgr, 'adwia')).toBe(false);
    expect(canAccessCompany(mgr, 'nova-labs')).toBe(true);
    expect(canAccessCompany(u({ platformAdmin: true }), 'anything')).toBe(true);
  });
});

describe('QA-15 / R-9: evaluation workflow', () => {
  const ev: PerformanceEvaluation = {
    id: 'e', number: 'PE-2026-0001', supplierId: 's', rmCode: null, periodFrom: null, periodTo: null, includeUnscored: true, templateVersion: 1,
    lines: [], sumPercent: 0, batches: 0, average: 0, bandKey: null, status: 'DRAFT', preparedBy: 'u', preparedAt: '', reviewedBy: null, reviewedAt: null, reviewComment: null,
  };
  const officer: AppUser = { id: 'o', name: 'o', title: '', username: 'u', active: true, platformAdmin: false, memberships: [{ companyId: 'adwia', role: 'QA_OFFICER' }] };
  const manager: AppUser = { id: 'm', name: 'm', title: '', username: 'u', active: true, platformAdmin: false, memberships: [{ companyId: 'adwia', role: 'QA_MANAGER' }] };
  it('officer submits, only the manager approves or returns; return needs a comment', () => {
    const sub = transition(ev, 'submit', officer, 'adwia', 'now');
    expect(sub.next?.status).toBe('SUBMITTED');
    expect(transition(sub.next!, 'approve', officer, 'adwia', 'now').code).toBe('NOT_ALLOWED');
    expect(transition(sub.next!, 'return', manager, 'adwia', 'now').code).toBe('COMMENT_REQUIRED');
    const ret = transition(sub.next!, 'return', manager, 'adwia', 'now', 'fix batches');
    expect(ret.next?.status).toBe('RETURNED');
    expect(transition(ret.next!, 'submit', officer, 'adwia', 'now').next?.status).toBe('SUBMITTED');
    const app = transition(sub.next!, 'approve', manager, 'adwia', 'now');
    expect(app.next?.status).toBe('APPROVED');
    expect(allowedActions(app.next!, manager, 'adwia')).toEqual([]);
  });
});
