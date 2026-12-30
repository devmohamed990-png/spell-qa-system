import type { RouteObject } from 'react-router-dom';
import { ReportPage, ReportsIndexPage } from './ReportsPages';

export const routes: RouteObject[] = [
  { path: '', element: <ReportsIndexPage /> },
  { path: ':report', element: <ReportPage /> },
];
