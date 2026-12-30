import type { RouteObject } from 'react-router-dom';
import { ImportPage } from './ImportPage';

/** Mounted at /c/:companyId/import/* */
export const routes: RouteObject[] = [{ index: true, element: <ImportPage /> }];
