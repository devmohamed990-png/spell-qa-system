import type { RouteObject } from 'react-router-dom';
import { RequirePermission } from '@/app/auth';
import { ConsignmentDetailPage } from './ConsignmentDetailPage';
import { ConsignmentFormPage } from './ConsignmentFormPage';
import { ConsignmentListPage } from './ConsignmentListPage';
import { ConsignmentPrintPage } from './ConsignmentPrintPage';

/** Mounted at `/c/:companyId/consignments/*`. */
export const routes: RouteObject[] = [
  { index: true, element: <ConsignmentListPage /> },
  { path: 'new', element: <RequirePermission perm="consignment.manage"><ConsignmentFormPage /></RequirePermission> },
  { path: ':id', element: <ConsignmentDetailPage /> },
  { path: ':id/edit', element: <RequirePermission perm="consignment.manage"><ConsignmentFormPage /></RequirePermission> },
  { path: ':id/print', element: <ConsignmentPrintPage /> },
];
