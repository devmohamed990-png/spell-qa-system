import { createContext, useContext, useState } from 'react';
import type { Company } from '@/domain/schemas';

export interface SettingsCtx {
  company: Company;
  companyId: string;
  canManage: boolean;
  saving: boolean;
  /** Saves the whole company; resolves to the saved company, or null after an error toast. */
  save: (next: Company) => Promise<Company | null>;
  /** Optional: lets a host page (company edit) know which editors have unsaved changes. */
  reportDirty?: (id: string, dirty: boolean) => void;
}
export const SettingsContext = createContext<SettingsCtx | null>(null);
export function useSettings(): SettingsCtx {
  const v = useContext(SettingsContext);
  if (!v) throw new Error('useSettings must be used inside <SettingsLayout>');
  return v;
}

/** Local draft that resets whenever the saved value changes (after a save, a refetch or a 409 reload). */
export function useDraft<T>(initial: T): [T, (v: T | ((p: T) => T)) => void, boolean] {
  const key = JSON.stringify(initial);
  const [seen, setSeen] = useState(key);
  const [draft, setDraft] = useState<T>(initial);
  if (seen !== key) {
    setSeen(key);
    setDraft(initial);
  }
  return [draft, setDraft, JSON.stringify(draft) !== key];
}
