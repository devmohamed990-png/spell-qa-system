import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AppShell } from './AppShell';
import { applyBrand } from './branding';

export function PlatformShell() {
  const { t } = useTranslation();
  useEffect(() => {
    applyBrand(undefined);
  }, []);
  return (
    <AppShell mode="platform" companyId="" name={t('app.name')} department={t('shell.platformAdmin')} rootLabel={t('shell.platform')} rootTo="/platform/companies">
      <Outlet />
    </AppShell>
  );
}
