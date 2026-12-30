import { Navigate, type RouteObject } from 'react-router-dom';
import { CompaniesPage } from './CompaniesPage';
import { NewCompanyPage } from './NewCompanyPage';
import { UsersPage } from './UsersPage';
import { CompanyEditPage } from './CompanyEditPage';
import { LicensePage } from '@/features/license/LicensePage';

/** Mounted at /platform/* */
export const routes: RouteObject[] = [
  { index: true, element: <Navigate to="companies" replace /> },
  { path: 'companies', element: <CompaniesPage /> },
  { path: 'companies/new', element: <NewCompanyPage /> },
  { path: 'companies/:companyId/edit', element: <CompanyEditPage /> },
  { path: 'users', element: <UsersPage /> },
  { path: 'license', element: <LicensePage /> },
];
