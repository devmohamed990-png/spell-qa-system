import type { Company, MaterialType } from './schemas';

/** QA-7: type from the company's RM code prefixes; anything else is OTHER. */
export function materialTypeFor(rmCode: string, rules: Company['materialTypes']): MaterialType {
  const hit = [...rules].sort((a, b) => b.prefix.length - a.prefix.length).find((r) => rmCode.startsWith(r.prefix));
  return hit?.type ?? 'OTHER';
}
