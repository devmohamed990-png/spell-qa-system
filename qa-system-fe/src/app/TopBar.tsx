import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { ChevronRight, KeyRound, LogOut, Menu as MenuIcon, PanelLeft, Search } from 'lucide-react';
import { roleIn } from '@/domain/permissions';
import { setLanguage, useLang } from '@/i18n';
import { IconButton } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { SpellLogo, SpellMark } from '@/components/brand/SpellLogo';
import { accountPasswordPath, useAuth } from './auth';
import { DemoBadge, isDemoUser } from './demo';
import { useBreadcrumbItems } from './layout';
import { ThemeMenu } from './ThemeMenu';

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

export interface TopBarProps {
  companyId: string;
  rootLabel: string;
  rootTo: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
  onOpenPalette: () => void;
}

export function TopBar({ companyId, rootLabel, rootTo, collapsed, onToggleCollapse, onOpenMobile, onOpenPalette }: TopBarProps) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const { user, signOut } = useAuth();
  const lang = useLang();
  const crumbs = useBreadcrumbItems();
  const role = roleIn(user, companyId);
  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface/85 px-3 backdrop-blur-md sm:px-4">
      <IconButton label={t('shell.openMenu')} className="lg:hidden" onClick={onOpenMobile}>
        <MenuIcon className="size-5" aria-hidden />
      </IconButton>
      <IconButton label={collapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')} className="hidden lg:inline-flex" onClick={onToggleCollapse}>
        <PanelLeft className="size-[18px] rtl:-scale-x-100" aria-hidden />
      </IconButton>

      <Link to={rootTo} aria-label={t('brand.full')} className="flex shrink-0 items-center gap-2 rounded-lg lg:hidden">
        <SpellMark size={28} />
        <span className="hidden min-[380px]:inline"><SpellLogo size="sm" hideMark short className="text-fg" /></span>
        <DemoBadge />
      </Link>
      <span aria-hidden className="flex-1 sm:hidden" />
      <nav aria-label={t('shell.breadcrumbs')} className="hidden min-w-0 flex-1 sm:block">
        <ol className="flex items-center gap-1.5 text-sm">
          <li className="min-w-0">
            <Link to={rootTo} className={cn('block truncate rounded px-1 font-medium', crumbs.length ? 'text-fg-subtle hover:text-fg' : 'font-semibold text-fg')}>
              {rootLabel}
            </Link>
          </li>
          {crumbs.map((c, i) => (
            <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
              <ChevronRight className="size-3.5 shrink-0 text-fg-subtle/60 rtl:rotate-180" aria-hidden />
              {c.to && i < crumbs.length - 1 ? (
                <Link to={c.to} className="truncate rounded px-1 text-fg-subtle hover:text-fg">
                  {c.label}
                </Link>
              ) : (
                <span className="truncate px-1 font-semibold text-fg" aria-current={i === crumbs.length - 1 ? 'page' : undefined}>
                  {c.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <button
        type="button"
        onClick={onOpenPalette}
        className="hidden h-9 w-64 items-center gap-2 rounded-lg border border-line-strong bg-surface-2 px-3 text-[13px] text-fg-subtle shadow-xs transition-colors hover:border-fg-subtle/50 md:flex"
        aria-label={t('palette.label')}
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-start">{t('palette.placeholderShort')}</span>
        <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-sans text-[10px] font-medium">Ctrl K</kbd>
      </button>
      <IconButton label={t('palette.label')} className="md:hidden" onClick={onOpenPalette}>
        <Search className="size-[18px]" aria-hidden />
      </IconButton>

      <IconButton
        label={lang === 'en' ? t('language.switchToAr') : t('language.switchToEn')}
        onClick={() => void setLanguage(lang === 'en' ? 'ar' : 'en')}
        className="w-auto px-2.5 text-[13px] font-semibold"
        data-testid="lang-switch"
      >
        {lang === 'en' ? 'ع' : 'EN'}
      </IconButton>

      <ThemeMenu />

      {user && (
        <Menu as="div" className="relative">
          <MenuButton className="flex items-center gap-2.5 rounded-full p-0.5 transition-colors hover:bg-sunken md:pe-3" aria-label={t('shell.userMenu')}>
            <span className="flex size-8 items-center justify-center rounded-full text-xs font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]" style={{ backgroundImage: 'linear-gradient(135deg, #1E44D6, #0AB8D2)' }}>{initials(user.name)}</span>
            <span className="hidden min-w-0 text-start leading-tight md:block">
              <span className="block max-w-36 truncate text-[13px] font-semibold text-fg">{user.name}</span>
              <span className="block max-w-36 truncate text-[11px] text-fg-subtle">{user.platformAdmin ? t('roles.PLATFORM_ADMIN') : role ? t(`roles.${role}`) : ''}</span>
            </span>
          </MenuButton>
          <MenuItems anchor={{ to: 'bottom end', gap: 6 }} transition className="z-50 w-64 rounded-xl border border-line bg-surface p-1 shadow-pop transition duration-100 data-[closed]:scale-95 data-[closed]:opacity-0 focus:outline-none">
            <div className="px-3 py-2.5">
              <p className="truncate text-sm font-semibold text-fg">{user.name}</p>
              <p className="truncate text-xs text-fg-subtle">{user.title}</p>
              <p className="truncate text-xs text-fg-subtle" dir="ltr">{t('shell.userMenuUsername', { username: user.username })}</p>
              <p className="mt-1.5 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand-ink">
                {user.platformAdmin ? t('roles.PLATFORM_ADMIN') : role ? t(`roles.${role}`) : '-'}
              </p>
            </div>
            <div className="my-1 h-px bg-line" />
            {!isDemoUser(user) && (
            <MenuItem>
              <button type="button" onClick={() => nav(accountPasswordPath(user, companyId || undefined))} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fg data-[focus]:bg-sunken">
                <KeyRound className="size-4 text-fg-subtle" aria-hidden />
                {t('auth.changePassword')}
              </button>
            </MenuItem>
            )}
            <MenuItem>
              <button type="button" onClick={() => void signOut()} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fg data-[focus]:bg-sunken">
                <LogOut className="size-4 text-fg-subtle" aria-hidden />
                {t('auth.signOut')}
              </button>
            </MenuItem>
          </MenuItems>
        </Menu>
      )}
    </header>
  );
}
