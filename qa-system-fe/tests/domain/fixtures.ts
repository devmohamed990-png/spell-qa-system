import fs from 'node:fs';
import path from 'node:path';
import type { Company, Consignment, Supplier } from '../../src/domain/schemas';

const seed = (id: string, f: string) => JSON.parse(fs.readFileSync(path.resolve('data/seed', id, f), 'utf8'));
export const adwia: Company = seed('adwia', 'company.json').company;
export const nova: Company = seed('nova-labs', 'company.json').company;
export const adwiaConsignments: Consignment[] = seed('adwia', 'consignments.json').items;
export const adwiaSuppliers: Supplier[] = seed('adwia', 'suppliers.json').items;
export const novaConsignments: Consignment[] = seed('nova-labs', 'consignments.json').items;
export const adwiaT = adwia.templates[0]!;
export const novaT = nova.templates[0]!;

export const mkLot = (over: Partial<Consignment>): Consignment => ({
  id: 'x', serial: 1, qcNo: 'R 1/26', rmCode: '11000000', rmName: 'X', supplierBatchNo: 'b', sapBatchNo: null,
  mfgDate: '2026-01-01', expDate: '2028-01-01', receivedDate: null, supplierId: 's1', manufacturerName: 'm', manufacturerCountry: null,
  decision: 'CONFORM', templateVersion: 1, scores: { delivery: null, price: null, quantity: null, quality: 'PASS' }, remarks: null,
  repeatGroupId: null, createdAt: '', updatedAt: '', createdBy: '', updatedBy: '', ...over,
});
