import { describe, expect, it } from 'vitest';
import { adwia, adwiaSuppliers, mkLot, adwiaT } from '../../domain/fixtures';
import { CONSIGNMENT_FIELDS, SUPPLIER_FIELDS, autoMap, autoMapDecisions, detectHeaderRow, optionFor } from '@/features/import/mapping';
import { cellToString, parseCsv } from '@/features/import/parse';
import { buildConsignmentRows, buildSupplierRows, parseDateCell, type ConsignmentImportCtx } from '@/features/import/rows';

const HEADERS = ['S.No', 'QC.No.', 'RM Code', 'RM Name', 'Supplier Batch No', 'SAP Batch No', 'Mfg. Date', 'Exp. Date', 'Supplier/Brokers Name', 'Supplier Address', 'Manufacturer', 'Manufacturer Address', 'Decision', 'QC Point'];

describe('QA-24: column auto-mapping', () => {
  it('maps the workbook-style headers to consignment fields', () => {
    const m = autoMap(HEADERS, CONSIGNMENT_FIELDS);
    expect(m.qcNo).toBe(1);
    expect(m.rmCode).toBe(2);
    expect(m.rmName).toBe(3);
    expect(m.supplierBatchNo).toBe(4);
    expect(m.sapBatchNo).toBe(5);
    expect(m.mfgDate).toBe(6);
    expect(m.expDate).toBe(7);
    expect(m.supplier).toBe(8);
    expect(m.manufacturerName).toBe(10);
    expect(m.decision).toBe(12);
  });
  it('one column is never used twice', () => {
    const used = Object.values(autoMap(HEADERS, CONSIGNMENT_FIELDS)).filter((v) => v !== null);
    expect(new Set(used).size).toBe(used.length);
  });
  it('maps supplier-only headers', () => {
    const m = autoMap(['Supplier Name', 'ERP Code', 'Street', 'City', 'Country'], SUPPLIER_FIELDS);
    expect([m.name, m.code, m.street, m.city, m.country]).toEqual([0, 1, 2, 3, 4]);
  });
  it('detects the header row below a title block', () => {
    const rows = [['Raw material evaluation 2026'], [''], HEADERS, ['1', 'R 1/26']];
    expect(detectHeaderRow(rows, CONSIGNMENT_FIELDS)).toBe(2);
  });
  it('maps decision values by key or label, English or Arabic', () => {
    const m = autoMapDecisions(['Conform', ' REJECT ', 'hold', 'مطابق', 'Pending'], adwiaT);
    expect(m).toEqual({ Conform: 'CONFORM', ' REJECT ': 'REJECT', hold: 'HOLD', 'مطابق': 'CONFORM', Pending: '' });
  });
  it('criterion cells match options by points or by label', () => {
    const delivery = adwiaT.criteria[0]!;
    expect(optionFor(delivery, '20')).toBe('DELAY_1W');
    expect(optionFor(delivery, 'On time')).toBe('ON_TIME');
    expect(optionFor(delivery, '')).toBeNull();
    expect(optionFor(delivery, '7')).toBeUndefined();
  });
});

describe('parsing', () => {
  it('parses CSV with quotes, semicolons and a BOM', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, y","he said ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'he said "hi"']]);
    expect(parseCsv('a;b;c\n1;2;3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });
  it('turns spreadsheet dates into ISO and reads common date formats', () => {
    expect(cellToString(new Date(Date.UTC(2026, 2, 5)))).toBe('2026-03-05');
    expect(parseDateCell('05/03/2026')).toBe('2026-03-05');
    expect(parseDateCell('2026-03-05')).toBe('2026-03-05');
    expect(parseDateCell('5.3.26')).toBe('2026-03-05');
    expect(parseDateCell('45000')).toBe('2023-03-15');
    expect(parseDateCell('')).toBeNull();
    expect(parseDateCell('31/02/2026')).toBeUndefined();
    expect(parseDateCell('soon')).toBeUndefined();
  });
});

const HEAD = ['QC.No.', 'RM Code', 'RM Name', 'Supplier/Brokers Name', 'Mfg. Date', 'Exp. Date', 'Decision', 'Delivery'];
const fields = autoMap(HEAD, CONSIGNMENT_FIELDS);
const ctx = (existing = [mkLot({ qcNo: 'R 5/26' })]): ConsignmentImportCtx => ({
  company: adwia, template: adwiaT, existing, suppliers: adwiaSuppliers, userId: 'u1', now: new Date('2026-12-30T00:00:00Z'),
  newId: (() => { let n = 0; return () => `t${++n}`; })(),
});
const run = (data: string[][], c: ConsignmentImportCtx = ctx()) =>
  buildConsignmentRows(data, { fields, criteria: { delivery: 7, price: null, quantity: null, quality: null }, decisions: { Conform: 'CONFORM', Reject: 'REJECT' } }, c);
const supplier = adwiaSuppliers[0]!.name;

describe('QA-24: row validation with the form rules', () => {
  it('a good row becomes a consignment with scores resolved from the decision', () => {
    const r = run([['R 10/26', '11000001', 'Gabapentin', supplier, '2026-01-01', '2028-01-01', 'Conform', '20']]);
    expect(r.rows[0]!.errors).toEqual([]);
    const c = r.valid[0]!;
    expect(c.decision).toBe('CONFORM');
    expect(c.scores).toMatchObject({ delivery: 'DELAY_1W', quality: 'PASS' });
    expect(c.supplierId).toBe(adwiaSuppliers[0]!.id);
    expect(c.templateVersion).toBe(1);
    expect(c.serial).toBe(2);
    expect(r.newSuppliers).toHaveLength(0);
  });

  it('a duplicate QC number is an error, against stored lots and earlier rows', () => {
    const good = ['R 10/26', '11000001', 'X', supplier, '2026-01-01', '2028-01-01', 'Conform', ''];
    const r = run([['R 5/26', '1', 'X', supplier, '2026-01-01', '2028-01-01', 'Conform', ''], good, [...good]]);
    expect(r.rows.map((x) => x.errors.map((e) => e.code))).toEqual([['QC_NO_TAKEN'], [], ['QC_NO_TAKEN']]);
    expect(r.valid).toHaveLength(1);
  });

  it('reports pattern, dates, decision and missing fields per row', () => {
    const r = run([
      ['bad', '', '', '', '', '', 'Maybe', ''],
      ['R 11/26', '1', 'X', supplier, '2028-01-01', '2026-01-01', 'Reject', ''],
      ['R 12/26', '1', 'X', supplier, '01/13/2026', '2028-01-01', 'Reject', '7'],
    ]);
    const codes = r.rows.map((x) => x.errors.map((e) => e.code));
    expect(codes[0]).toEqual(expect.arrayContaining(['QC_NO_PATTERN', 'RM_CODE_REQUIRED', 'RM_NAME_REQUIRED', 'SUPPLIER_REQUIRED', 'DATES_REQUIRED', 'DECISION_UNMAPPED']));
    expect(codes[1]).toEqual(['INVALID_DATES']);
    expect(codes[2]).toEqual(expect.arrayContaining(['DATE_UNREADABLE', 'SCORE_UNKNOWN']));
    expect(r.valid).toHaveLength(0);
  });

  it('creates a supplier by name only for valid rows and reuses it within the file', () => {
    const row = (qc: string, ok = true) => [qc, '1', 'X', 'Brand New Chem Ltd', '2026-01-01', '2028-01-01', ok ? 'Conform' : 'Maybe', ''];
    const r = run([row('R 20/26'), row('R 21/26'), row('R 22/26', false)]);
    expect(r.newSuppliers).toHaveLength(1);
    expect(r.newSuppliers[0]).toMatchObject({ name: 'Brand New Chem Ltd', inErpMaster: false, active: true });
    expect(r.valid.map((c) => c.supplierId)).toEqual([r.newSuppliers[0]!.id, r.newSuppliers[0]!.id]);
    expect(r.rows[2]!.supplier).toBeUndefined();
  });

  it('skips blank rows and offsets the reported line number', () => {
    const r = run([[''], ['R 30/26', '1', 'X', supplier, '2026-01-01', '2028-01-01', 'Conform', '']], { ...ctx(), lineOffset: 4 });
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!.line).toBe(5);
  });
});

describe('suppliers-only mode', () => {
  const f = autoMap(['Supplier Name', 'ERP Code', 'Street', 'City', 'Country'], SUPPLIER_FIELDS);
  it('validates names (required, unique in data and file) and builds supplier records', () => {
    const r = buildSupplierRows([['New Co', '77', 'S 1', 'Cairo', 'Egypt'], ['new  co', '', '', '', ''], ['', '', '', '', ''], ['x', '', '', '', ''], [adwiaSuppliers[0]!.name, '', '', '', '']], f, adwiaSuppliers, () => 'rnd');
    expect(r.rows.map((x) => x.errors.map((e) => e.code))).toEqual([[], ['SUPPLIER_NAME_TAKEN'], [], ['SUPPLIER_NAME_TAKEN']]);
    expect(r.valid[0]).toMatchObject({ id: 'sup-77', erpCode: '77', city: 'Cairo', country: 'Egypt', inErpMaster: true });
    expect(r.valid.map((s) => s.name)).toEqual(['New Co', 'x']);
    expect(r.rows[3]!.errors[0]!.code).toBe('SUPPLIER_NAME_TAKEN');
  });
});
