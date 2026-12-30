import { Navigate, type RouteObject } from 'react-router-dom';
import { SettingsLayout } from './SettingsLayout';
import { GeneralPage } from './GeneralPage';
import { BrandingPage } from './BrandingPage';
import { TemplatePage } from './TemplatePage';
import { FormsPage } from './FormsPage';
import { UsersPage } from './UsersPage';
import { DataPage } from './DataPage';

/** Mounted at /c/:companyId/settings/* */
export const routes: RouteObject[] = [
  {
    element: <SettingsLayout />,
    children: [
      { index: true, element: <Navigate to="general" replace /> },
      { path: 'general', element: <GeneralPage /> },
      { path: 'branding', element: <BrandingPage /> },
      { path: 'template', element: <TemplatePage /> },
      { path: 'forms', element: <FormsPage /> },
      { path: 'users', element: <UsersPage /> },
      { path: 'data', element: <DataPage /> },
    ],
  },
];
