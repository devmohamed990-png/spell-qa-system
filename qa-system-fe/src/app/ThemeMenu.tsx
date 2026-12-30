import { useTranslation } from 'react-i18next';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { Check, Palette } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { DEFAULT_THEME, getThemeDef, THEMES, useTheme, type ThemeChoice } from './theme';

const SYSTEM_SPLIT = 'linear-gradient(135deg, #fbfbfc 50%, #15171c 50%)';

/** Tiny preview: sidebar strip, main surface and accent dot. */
export function ThemeSwatch({ choice, className }: { choice: ThemeChoice; className?: string }) {
  if (choice === 'system') {
    return <span aria-hidden className={cn('inline-block size-5 shrink-0 rounded-md border border-line', className)} style={{ background: SYSTEM_SPLIT }} />;
  }
  const s = getThemeDef(choice).swatches;
  return (
    <span aria-hidden className={cn('relative inline-flex h-5 w-7 shrink-0 overflow-hidden rounded-md border', className)} style={{ background: s.main, borderColor: s.border }}>
      <span className="w-2.5" style={{ background: s.sidebar }} />
      <span className="m-auto size-2 rounded-full" style={{ background: s.accent }} />
    </span>
  );
}

/** Palette button with a menu of the five themes plus System. */
export function ThemeMenu() {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const rows: ThemeChoice[] = [DEFAULT_THEME, ...THEMES.map((d) => d.id).filter((id) => id !== DEFAULT_THEME), 'system'];
  return (
    <Menu as="div" className="relative">
      <MenuButton as={IconButton} label={t('theme.label')}>
        <Palette className="size-[18px]" aria-hidden />
      </MenuButton>
      <MenuItems anchor={{ to: 'bottom end', gap: 6 }} transition className="z-50 w-56 rounded-xl border border-line bg-surface p-1 shadow-pop transition duration-100 data-[closed]:scale-95 data-[closed]:opacity-0 focus:outline-none">
        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">{t('theme.label')}</p>
        {rows.map((id) => (
          <MenuItem key={id}>
            <button type="button" onClick={() => setTheme(id)} aria-pressed={theme === id} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fg data-[focus]:bg-sunken">
              <ThemeSwatch choice={id} />
              <span className="flex-1 text-start">{t(`theme.${id}`)}{id === DEFAULT_THEME && <span className="ms-1.5 text-xs text-fg-subtle">{t('theme.default')}</span>}</span>
              {theme === id && <Check className="size-4 text-brand-ink" aria-hidden />}
            </button>
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}
