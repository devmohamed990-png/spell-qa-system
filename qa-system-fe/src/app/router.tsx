import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Permission } from '@/domain/permissions';
import { LoginPage } from '@/features/auth/LoginPage';
import { CompanyPickerPage } from '@/features/auth/CompanyPickerPage';
import { ChangePasswordPage, ChangePasswordRoute } from '@/features/auth/ChangePasswordPage';
import { NotFoundState } from '@/components/ui/States';
import { ButtonLink } from '@/components/ui/Button';
import { AuthLoading, RequireAuth, RequireMember, RequirePermission, startPath, useAuth } from './auth';
import { areaComponent } from './areas';
import { CompanyShell } from './CompanyShell';
import { PlatformShell } from './PlatformShell';

const AREAS: { path: string; area: string; perms: Permission[] }[] = [
  { path: 'consignments/*', area: 'consignments', perms: ['consignment.view'] },
  { path: 'materials/*', area: 'materials', perms: ['consignment.view'] },
  { path: 'evaluations/*', area: 'evaluations', perms: ['evaluation.view'] },
  { path: 'suppliers/*', area: 'suppliers', perms: ['supplier.view'] },
  { path: 'reports/*', area: 'reports', perms: ['report.view'] },
  { path: 'import/*', area: 'import', perms: ['consignment.manage', 'supplier.manage'] },
  { path: 'settings/*', area: 'settings', perms: ['settings.view'] },
];

function Home() {
  const { user, loading, mustChangePassword } = useAuth();
  if (loading) return <AuthLoading />;
  if (!user) return <Navigate to="/login" replace />;
  if (mustChangePassword) return <Navigate to="/change-password" replace />;
  return <Navigate to={startPath(user)} replace />;
}

function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-xl p-10">
      <NotFoundState actions={<ButtonLink to="/" variant="primary">{t('states.goHome')}</ButtonLink>} />
    </div>
  );
}

function Area({ area }: { area: string }) {
  const Comp = areaComponent(area);
  return <Comp />;
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<ChangePasswordRoute />} />
      <Route path="/select-company" element={<RequireAuth><CompanyPickerPage /></RequireAuth>} />
      <Route
        path="/c/:companyId"
        element={
          <RequireAuth>
            <RequireMember>
              <CompanyShell />
            </RequireMember>
          </RequireAuth>
        }
      >
        <Route index element={<RequirePermission perm="dashboard.view"><Area area="dashboard" /></RequirePermission>} />
        <Route path="change-password" element={<ChangePasswordPage />} />
        {AREAS.map((a) => (
          <Route key={a.area} path={a.path} element={<RequirePermission perm={a.perms}><Area area={a.area} /></RequirePermission>} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route
        path="/platform"
        element={
          <RequireAuth>
            <RequirePermission perm="platform.manage">
              <PlatformShell />
            </RequirePermission>
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="companies" replace />} />
        <Route path="change-password" element={<ChangePasswordPage />} />
        <Route path="*" element={<Area area="platform" />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
