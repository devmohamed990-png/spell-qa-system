import { Copyright } from '@/components/brand/Copyright';
import { Fragment } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { SpellLogo, SpellMark } from '@/components/brand/SpellLogo';
import { can, roleIn } from '@/domain/permissions';
import { useLicense, usePlatform } from '@/data/hooks';
import { cn } from '@/components/ui/cn';
import { CompanyMark } from '@/components/ui/CompanyMark';
import { useAuth } from './auth';
import { DemoBadge } from './demo';
import { NAV_GROUPS, PLATFORM_NAV, hrefOf, type NavGroup } from './nav';

export interface SidebarProps {
  mode: 'company' | 'platform';
  companyId: string;
  name: string;
  department?: string;
  logoDataUrl?: string | null;
  color?: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}

function CompanySwitcher({ companyId, name, department, logoDataUrl, color, collapsed, mode }: SidebarProps) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const { user } = useAuth();
  const platform = usePlatform();
  const role = user?.platformAdmin ? 'PLATFORM_ADMIN' : roleIn(user, companyId);
  const companies = (platform.data?.companies ?? []).filter(
    (c) => c.active && (user?.platformAdmin || user?.memberships.some((m) => m.companyId === c.id)),
  );
  return (
    <Menu as="div" className="relative">
      <MenuButton
        className={cn(
          'group flex w-full items-center gap-3 rounded-xl border border-nav-line bg-nav-hover p-2 text-start shadow-[inset_0_1px_0_rgb(255_255_255/0.04)] transition-colors hover:bg-nav-active data-[open]:bg-nav-active focus-visible:outline-brand',
          collapsed && 'justify-center border-transparent bg-transparent p-1',
        )}
        aria-label={t('shell.switchCompany')}
      >
        <CompanyMark name={name} logoDataUrl={logoDataUrl} color={color} size="sm" className="!size-8 rounded-lg" />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-nav-fg">{name}</span>
              <span className="block truncate text-xs text-nav-muted">{mode === 'platform' ? t('shell.platformAdmin') : role ? t(`roles.${role}`) : department}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-nav-muted group-hover:text-nav-fg" aria-hidden />
          </>
        )}
      </MenuButton>
      <MenuItems
        anchor={{ to: 'bottom start', gap: 6 }}
        transition
        className="z-50 w-64 rounded-xl border border-line bg-surface p-1 shadow-pop transition duration-100 ease-out focus:outline-none data-[closed]:scale-95 data-[closed]:opacity-0"
      >
        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">{t('shell.companies')}</p>
        {companies.map((c) => (
          <MenuItem key={c.id}>
            <button
              type="button"
              onClick={() => nav(`/c/${c.id}`)}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-start text-sm text-fg data-[focus]:bg-brand-soft"
            >
              <CompanyMark name={c.name} logoDataUrl={c.logoDataUrl} color={c.primaryColor} size="sm" />
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              {c.id === companyId && <Check className="size-4 text-brand-ink" aria-hidden />}
            </button>
          </MenuItem>
        ))}
        <div className="my-1 h-px bg-line" />
        <MenuItem>
          <button type="button" onClick={() => nav('/select-company')} className="flex w-full items-center rounded-lg px-3 py-2 text-start text-sm text-fg-muted data-[focus]:bg-sunken">
            {t('shell.allCompanies')}
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}

export function Sidebar(props: SidebarProps) {
  const { t } = useTranslation();
  const license = useLicense();
  const { user } = useAuth();
  const { mode, companyId, collapsed, onNavigate } = props;
  const groups: NavGroup[] = mode === 'platform' ? PLATFORM_NAV : NAV_GROUPS;
  const platformAdmin = !!user && can(user, companyId, 'platform.manage');
  const visible = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => i.perms.every((p) => can(user, companyId, p))) }))
    .filter((g) => g.items.length > 0);
  if (mode === 'company' && platformAdmin) visible.push({ key: 'platform', items: PLATFORM_NAV[0]!.items });

  return (
    <div className="flex h-full flex-col bg-nav text-nav-fg">
      <div className={cn('flex h-14 shrink-0 items-center border-b border-nav-line px-3 text-nav-fg', collapsed && 'justify-center px-2')}>
        <Link
          to={props.mode === 'platform' ? '/platform/companies' : `/c/${companyId}`}
          onClick={onNavigate}
          title={t('brand.full')}
          aria-label={t('brand.full')}
          className="flex min-w-0 items-center rounded-lg px-1.5 py-1 transition-colors hover:bg-nav-hover focus-visible:outline-brand"
        >
          {collapsed ? <SpellMark size={32} /> : <SpellLogo size="sm" onNav />}
          {!collapsed && <DemoBadge className="ms-2" />}
        </Link>
      </div>
      <div className={cn('p-3', collapsed && 'px-2')}>
        <CompanySwitcher {...props} />
      </div>
      <nav aria-label={t('shell.primaryNav')} className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {visible.map((g) => (
          <Fragment key={g.key}>
            <div>
              {!collapsed && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-nav-muted/80">{t(`nav.groups.${g.key}`)}</p>}
              {collapsed && <div className="mx-2 mb-1.5 h-px bg-nav-line" />}
              <ul className="space-y-0.5">
                {g.items.map((item) => (
                  <li key={item.key}>
                    <NavLink
                      to={hrefOf(companyId, item)}
                      end={item.end}
                      onClick={onNavigate}
                      title={collapsed ? t(`nav.${item.key}`) : undefined}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors',
                          collapsed && 'justify-center px-0',
                          isActive ? 'bg-nav-active text-nav-active-fg' : 'text-nav-muted hover:bg-nav-hover hover:text-nav-fg',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span aria-hidden className="absolute inset-y-1.5 start-0 w-[3px] rounded-full bg-brand" />}
                          <item.icon className={cn('size-[18px] shrink-0', isActive ? 'text-nav-active-fg' : 'opacity-80 group-hover:opacity-100')} aria-hidden />
                          {!collapsed && <span className="truncate">{t(`nav.${item.key}`)}</span>}
                          {collapsed && <span className="sr-only">{t(`nav.${item.key}`)}</span>}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          </Fragment>
        ))}
      </nav>
      {!collapsed && (
        <div className="border-t border-nav-line p-3">
          <p className="px-1 text-[11px] text-nav-muted">{t('app.mvpShort')}</p>
          {license.data?.licensee && <p className="truncate px-1 text-[11px] text-nav-muted" title={license.data.licensee}>{t('license.licensedTo', { name: license.data.licensee })}</p>}
          <Copyright nav className="mt-0.5 px-1 !text-[11px]" />
        </div>
      )}
    </div>
  );
}
