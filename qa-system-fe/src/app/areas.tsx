import { Suspense, lazy, type ComponentType } from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { ComingSoon } from '@/features/_placeholder/ComingSoon';
import { Skeleton } from '@/components/ui/States';

type AreaModule = { routes: RouteObject[] };
const loaders = import.meta.glob<AreaModule>('../features/*/routes.tsx');

function Routed({ routes }: { routes: RouteObject[] }) {
  return useRoutes(routes);
}

const cache = new Map<string, ComponentType>();
/**
 * Lazy feature area. Each `src/features/<area>/routes.tsx` exports `routes: RouteObject[]` with paths relative to
 * the area mount point (`/c/:companyId/<area>/*`; the dashboard is mounted at `/c/:companyId`).
 * Missing files fall back to the "Coming soon" placeholder.
 */
export function areaComponent(area: string): ComponentType {
  const hit = cache.get(area);
  if (hit) return hit;
  const loader = loaders[`../features/${area}/routes.tsx`];
  let Comp: ComponentType;
  if (!loader) {
    Comp = () => <ComingSoon area={area} />;
  } else {
    const Lazy = lazy(async () => {
      const m = await loader();
      return { default: () => <Routed routes={m.routes} /> };
    });
    Comp = () => (
      <Suspense fallback={<div className="mx-auto max-w-[1440px] space-y-4 p-8"><Skeleton className="h-8 w-64" /><Skeleton className="h-64 w-full" /></div>}>
        <Lazy />
      </Suspense>
    );
  }
  cache.set(area, Comp);
  return Comp;
}
