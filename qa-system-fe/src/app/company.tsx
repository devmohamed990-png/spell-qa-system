import { createContext, useContext } from 'react';
import type { Company } from '@/domain/schemas';

export const CompanyContext = createContext<Company | null>(null);
/** The company of the current /c/:companyId route (set by the company shell once loaded). */
export function useCurrentCompany(): Company | null {
  return useContext(CompanyContext);
}
