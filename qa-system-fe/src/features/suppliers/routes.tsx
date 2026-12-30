import type { RouteObject } from 'react-router-dom';
import { SupplierDetailPage } from './SupplierDetailPage';
import { SuppliersListPage } from './SuppliersListPage';

export const routes: RouteObject[] = [
  { path: '', element: <SuppliersListPage /> },
  { path: ':supplierId', element: <SupplierDetailPage /> },
];
