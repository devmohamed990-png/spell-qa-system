import type { RouteObject } from 'react-router-dom';
import { RequirePermission } from '@/app/auth';
import { EvaluationDetailPage } from './EvaluationDetailPage';
import { EvaluationFormPage } from './EvaluationFormPage';
import { EvaluationListPage } from './EvaluationListPage';
import { EvaluationPrintPage } from './EvaluationPrintPage';

/** Mounted at `/c/:companyId/evaluations/*`. `new` accepts `?supplierId=&rmCode=`. */
export const routes: RouteObject[] = [
  { index: true, element: <EvaluationListPage /> },
  { path: 'new', element: <RequirePermission perm="evaluation.manage"><EvaluationFormPage /></RequirePermission> },
  { path: ':id', element: <EvaluationDetailPage /> },
  { path: ':id/edit', element: <RequirePermission perm="evaluation.manage"><EvaluationFormPage /></RequirePermission> },
  { path: ':id/print', element: <EvaluationPrintPage /> },
];
