import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

export interface Crumb {
  label: string;
  to?: string;
}
interface CrumbCtx {
  items: Crumb[];
  setItems: (c: Crumb[]) => void;
}
const BreadcrumbContext = createContext<CrumbCtx | null>(null);

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Crumb[]>([]);
  const value = useMemo(() => ({ items, setItems }), [items]);
  return <BreadcrumbContext.Provider value={value}>{children}</BreadcrumbContext.Provider>;
}
export function useBreadcrumbItems(): Crumb[] {
  return useContext(BreadcrumbContext)?.items ?? [];
}

/** Pages declare their trail; the top bar renders it (after the company name). Cleared on unmount. */
export function useBreadcrumbs(items: Crumb[]): void {
  const ctx = useContext(BreadcrumbContext);
  const setItems = ctx?.setItems;
  const key = JSON.stringify(items);
  useEffect(() => {
    if (!setItems) return;
    setItems(JSON.parse(key) as Crumb[]);
    return () => setItems([]);
  }, [key, setItems]);
}

/** Content container: max 1440px, responsive gutters. */
export function PageContainer({ children, className, narrow }: { children: ReactNode; className?: string; narrow?: boolean }) {
  return (
    <div className={cn('animate-rise mx-auto w-full px-4 py-6 sm:px-6 lg:px-8 lg:py-8', narrow ? 'max-w-3xl' : 'max-w-[1440px]', className)}>
      {children}
    </div>
  );
}
