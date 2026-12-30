import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions, Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react';
import { Building2, CornerDownLeft, Languages, LogOut, Moon, Search, type LucideIcon } from 'lucide-react';
import { can } from '@/domain/permissions';
import { setLanguage, useLang } from '@/i18n';
import { useAuth } from './auth';
import { NAV_GROUPS, PLATFORM_NAV, hrefOf } from './nav';
import { useTheme } from './theme';

interface Cmd {
  id: string;
  label: string;
  group: string;
  icon: LucideIcon;
  run: () => void;
}

export function CommandPalette({ open, onClose, companyId }: { open: boolean; onClose: () => void; companyId: string }) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const { user, signOut } = useAuth();
  const theme = useTheme();
  const lang = useLang();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const commands = useMemo<Cmd[]>(() => {
    const list: Cmd[] = [];
    if (companyId) {
      for (const g of NAV_GROUPS)
        for (const i of g.items)
          if (i.perms.every((p) => can(user, companyId, p)))
            list.push({ id: `nav-${i.key}`, label: t(`nav.${i.key}`), group: t('palette.navigate'), icon: i.icon, run: () => nav(hrefOf(companyId, i)) });
    }
    if (can(user, companyId, 'platform.manage'))
      for (const i of PLATFORM_NAV[0]!.items)
        list.push({ id: `nav-${i.key}`, label: t(`nav.${i.key}`), group: t('palette.navigate'), icon: i.icon, run: () => nav(i.to) });
    list.push(
      { id: 'companies', label: t('shell.allCompanies'), group: t('palette.navigate'), icon: Building2, run: () => nav('/select-company') },
      { id: 'lang', label: lang === 'en' ? t('language.switchToAr') : t('language.switchToEn'), group: t('palette.actions'), icon: Languages, run: () => void setLanguage(lang === 'en' ? 'ar' : 'en') },
      { id: 'theme', label: theme.family === 'dark' ? t('theme.switchToLight') : t('theme.switchToDark'), group: t('palette.actions'), icon: Moon, run: theme.toggle },
      { id: 'signout', label: t('auth.signOut'), group: t('palette.actions'), icon: LogOut, run: () => void signOut() },
    );
    return list;
  }, [companyId, user, t, nav, lang, theme, signOut]);

  const filtered = query.trim() ? commands.filter((c) => c.label.toLowerCase().includes(query.trim().toLowerCase())) : commands;

  return (
    <Dialog open={open} onClose={onClose} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-[var(--overlay)] backdrop-blur-[2px] transition duration-150 data-[closed]:opacity-0" />
      <div className="fixed inset-0 flex items-start justify-center p-4 pt-[12vh]">
        <DialogPanel transition className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-modal transition duration-150 data-[closed]:scale-95 data-[closed]:opacity-0">
          <Combobox<Cmd | null>
            value={null}
            onChange={(c) => {
              if (!c) return;
              onClose();
              c.run();
            }}
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-4 text-fg-subtle" aria-hidden />
              <ComboboxInput
                autoFocus
                aria-label={t('palette.label')}
                placeholder={t('palette.placeholder')}
                onChange={(e) => setQuery(e.target.value)}
                className="h-12 w-full bg-transparent text-sm text-fg placeholder:text-fg-subtle focus:outline-none"
              />
              <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] font-medium text-fg-subtle">Esc</kbd>
            </div>
            <ComboboxOptions static className="max-h-80 overflow-y-auto p-2">
              {filtered.length === 0 && <p className="px-3 py-8 text-center text-sm text-fg-subtle">{t('status.noResults')}</p>}
              {filtered.map((c, i) => (
                <div key={c.id}>
                  {(i === 0 || filtered[i - 1]!.group !== c.group) && (
                    <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">{c.group}</p>
                  )}
                  <ComboboxOption value={c} className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-fg data-[focus]:bg-brand-soft">
                    <c.icon className="size-4 text-fg-subtle group-data-[focus]:text-brand-ink" aria-hidden />
                    <span className="flex-1 truncate">{c.label}</span>
                    <CornerDownLeft className="size-3.5 text-fg-subtle opacity-0 group-data-[focus]:opacity-100 rtl:-scale-x-100" aria-hidden />
                  </ComboboxOption>
                </div>
              ))}
            </ComboboxOptions>
          </Combobox>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
