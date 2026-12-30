import { Building, KeyRound, Users, ChartColumn, ClipboardCheck, FileUp, FlaskConical, LayoutDashboard, PackageCheck, Settings, Truck, type LucideIcon } from 'lucide-react';
import type { Permission } from '@/domain/permissions';

export interface NavItem {
  key: string;
  /** relative to /c/:companyId (empty = dashboard) or absolute when it starts with "/" */
  to: string;
  icon: LucideIcon;
  perms: Permission[];
  end?: boolean;
}
export interface NavGroup {
  key: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  { key: 'overview', items: [{ key: 'dashboard', to: '', icon: LayoutDashboard, perms: ['dashboard.view'], end: true }] },
  {
    key: 'quality',
    items: [
      { key: 'consignments', to: 'consignments', icon: PackageCheck, perms: ['consignment.view'] },
      { key: 'materials', to: 'materials', icon: FlaskConical, perms: ['consignment.view'] },
      { key: 'evaluations', to: 'evaluations', icon: ClipboardCheck, perms: ['evaluation.view'] },
    ],
  },
  { key: 'masterData', items: [{ key: 'suppliers', to: 'suppliers', icon: Truck, perms: ['supplier.view'] }] },
  { key: 'reports', items: [{ key: 'reports', to: 'reports', icon: ChartColumn, perms: ['report.view'] }] },
  {
    key: 'administration',
    items: [
      { key: 'import', to: 'import', icon: FileUp, perms: ['consignment.manage', 'supplier.manage'] },
      { key: 'settings', to: 'settings', icon: Settings, perms: ['settings.view'] },
    ],
  },
];

export const PLATFORM_NAV: NavGroup[] = [
  {
    key: 'platform',
    items: [
      { key: 'companies', to: '/platform/companies', icon: Building, perms: ['platform.manage'] },
      { key: 'users', to: '/platform/users', icon: Users, perms: ['platform.manage'] },
      { key: 'license', to: '/platform/license', icon: KeyRound, perms: ['platform.manage'] },
    ],
  },
];

export const hrefOf = (companyId: string, item: NavItem): string =>
  item.to.startsWith('/') ? item.to : `/c/${companyId}${item.to ? `/${item.to}` : ''}`;
