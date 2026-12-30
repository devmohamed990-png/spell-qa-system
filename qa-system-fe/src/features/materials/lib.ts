import type { MaterialType } from '@/domain/schemas';
import type { ConsignmentRow } from '@/features/consignments/lib';

export interface MaterialSummary {
  rmCode: string;
  rmName: string;
  type: MaterialType;
  lots: ConsignmentRow[];
  supplierIds: string[];
  /** mean of the lots' score percents, null without lots */
  average: number | null;
  /** lots whose template decision has the `danger` tone (ADWIA: Reject) */
  rejects: number;
}

/** Materials are derived from consignments, grouped by RM code (latest lot gives the name). */
export function deriveMaterials(rows: ConsignmentRow[]): MaterialSummary[] {
  const groups = new Map<string, ConsignmentRow[]>();
  for (const r of rows) {
    const list = groups.get(r.c.rmCode);
    if (list) list.push(r);
    else groups.set(r.c.rmCode, [r]);
  }
  return Array.from(groups, ([rmCode, lots]) => {
    const latest = lots.reduce((a, b) => (b.c.serial > a.c.serial ? b : a));
    return {
      rmCode,
      rmName: latest.c.rmName,
      type: latest.type,
      lots,
      supplierIds: Array.from(new Set(lots.map((l) => l.c.supplierId))),
      average: lots.length === 0 ? null : lots.reduce((s, l) => s + l.summary.percent, 0) / lots.length,
      rejects: lots.filter((l) => l.decision?.tone === 'danger').length,
    };
  }).sort((a, b) => a.rmCode.localeCompare(b.rmCode));
}
