import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react';
import { Sidebar, type SidebarProps } from './Sidebar';
import { TopBar } from './TopBar';
import { CommandPalette } from './CommandPalette';
import { BreadcrumbProvider } from './layout';
import { LicenseExpiryBanner } from '@/features/license/LicenseExpiryBanner';

const KEY = 'qa.sidebar';

export interface AppShellProps extends Omit<SidebarProps, 'collapsed' | 'onNavigate'> {
  rootLabel: string;
  rootTo: string;
  children: ReactNode;
}

/** Collapsible sidebar (drawer on mobile) + slim top bar + command palette. */
export function AppShell({ children, rootLabel, rootTo, ...side }: AppShellProps) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(KEY) === 'collapsed';
    } catch {
      return false;
    }
  });
  const [mobile, setMobile] = useState(false);
  const [palette, setPalette] = useState(false);

  const toggle = useCallback(() => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(KEY, c ? 'open' : 'collapsed');
      } catch {
        /* UI preference only */
      }
      return !c;
    });
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((o) => !o);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  return (
    <BreadcrumbProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">
        {t('shell.skipToContent')}
      </a>
      <div className="flex min-h-dvh">
        <aside
          className="no-print sticky top-0 hidden h-dvh shrink-0 border-e border-nav-line transition-[width] duration-200 lg:block"
          style={{ width: collapsed ? 72 : 264 }}
        >
          <Sidebar {...side} collapsed={collapsed} />
        </aside>

        <Dialog open={mobile} onClose={() => setMobile(false)} className="relative z-50 lg:hidden">
          <DialogBackdrop transition className="fixed inset-0 bg-[var(--overlay)] transition duration-200 data-[closed]:opacity-0" />
          <div className="fixed inset-0 flex">
            <DialogPanel transition className="h-full w-72 max-w-[85vw] shadow-modal transition duration-200 ease-out data-[closed]:ltr:-translate-x-full data-[closed]:rtl:translate-x-full">
              <Sidebar {...side} onNavigate={() => setMobile(false)} />
            </DialogPanel>
          </div>
        </Dialog>

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            companyId={side.companyId}
            rootLabel={rootLabel}
            rootTo={rootTo}
            collapsed={collapsed}
            onToggleCollapse={toggle}
            onOpenMobile={() => setMobile(true)}
            onOpenPalette={() => setPalette(true)}
          />
          <LicenseExpiryBanner />
          <main id="main" className="min-w-0 flex-1">
            {children}
          </main>
        </div>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} companyId={side.companyId} />
    </BreadcrumbProvider>
  );
}
