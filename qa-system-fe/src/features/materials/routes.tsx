import type { RouteObject } from 'react-router-dom';
import { MaterialDetailPage } from './MaterialDetailPage';
import { MaterialListPage } from './MaterialListPage';

/** Mounted at `/c/:companyId/materials/*`; the detail path segment is the URL-encoded RM code. */
export const routes: RouteObject[] = [
  { index: true, element: <MaterialListPage /> },
  { path: ':rmCode', element: <MaterialDetailPage /> },
];
