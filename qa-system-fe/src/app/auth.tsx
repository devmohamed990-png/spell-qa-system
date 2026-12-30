import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { AppUser } from '@/domain/schemas';
import { can, canAccessCompany, type Permission } from '@/domain/permissions';
import { useLogin, useLogout, useMe } from '@/data/hooks';
import { ForbiddenState, Skeleton } from '@/components/ui/States';

export interface AuthValue {
  user: AppUser | null;
  /** QA-33: the session may only change its password. */
  mustChangePassword?: boolean;
  signIn: (username: string, password: string, remember?: boolean) => Promise<unknown> | void;
  signOut: () => Promise<unknown> | void;
  /** true while the session (GET /api/auth/me) is being checked */
  loading: boolean;
}
export const AuthContext = createContext<AuthValue | null>(null);

/** After an explicit sign-out the guards must not remember the page as "next". */
let explicitSignOut = false;
export const clearSignOutFlag = () => {
  explicitSignOut = false;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const login = useLogin();
  const logout = useLogout();
  const nav = useNavigate();
  const user = me.data?.user ?? null;
  const mustChangePassword = me.data?.mustChangePassword ?? false;

  const signIn = useCallback(
    async (username: string, password: string, remember = false) => {
      const body = { username, password, remember };
      const res = await login.mutateAsync(body);
      explicitSignOut = false;
      return res;
    },
    [login],
  );
  const signOut = useCallback(async () => {
    explicitSignOut = true;
    try {
      await logout.mutateAsync();
    } finally {
      nav('/login', { replace: true });
    }
  }, [logout, nav]);

  const value = useMemo<AuthValue>(
    () => ({ user, mustChangePassword, signIn, signOut, loading: me.isPending }),
    [user, mustChangePassword, signIn, signOut, me.isPending],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Only same-site relative paths are accepted as a post-login destination. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null;
  if (next.startsWith('/login') || next.startsWith('/change-password')) return null;
  return next;
}

/** Where a user lands first: the only company, otherwise the picker. */
export function startPath(user: AppUser): string {
  const only = !user.platformAdmin && user.memberships.length === 1 ? user.memberships[0]! : null;
  return only ? `/c/${only.companyId}` : '/select-company';
}

/** Voluntary change-password screen inside a shell the user can open. */
export function accountPasswordPath(user: AppUser, companyId?: string): string {
  if (companyId) return `/c/${companyId}/change-password`;
  const first = user.memberships[0];
  if (first) return `/c/${first.companyId}/change-password`;
  return '/platform/change-password';
}

/** Company id from `/c/:companyId`. */
export function useCompanyId(): string {
  return useParams().companyId ?? '';
}

export function useCan(perm: Permission): boolean {
  const { user } = useAuth();
  const companyId = useCompanyId();
  return can(user, companyId, perm);
}

export function Can({ perm, children, fallback = null }: { perm: Permission | Permission[]; children: ReactNode; fallback?: ReactNode }) {
  const { user } = useAuth();
  const companyId = useCompanyId();
  const perms = Array.isArray(perm) ? perm : [perm];
  return perms.every((p) => can(user, companyId, p)) ? <>{children}</> : <>{fallback}</>;
}

export function AuthLoading() {
  return (
    <div className="mx-auto max-w-md space-y-3 p-10" role="status" aria-busy>
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

/**
 * Not signed in -> /login?next=<url> (QA-30).
 * Signed in with a temporary password -> /change-password from every route (QA-33).
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, mustChangePassword } = useAuth();
  const loc = useLocation();
  if (loading) return <AuthLoading />;
  const here = loc.pathname + loc.search;
  if (!user) {
    const q = explicitSignOut || here === '/' ? '' : `?next=${encodeURIComponent(here)}`;
    return <Navigate to={`/login${q}`} replace />;
  }
  if (mustChangePassword) {
    const q = safeNext(here) ? `?next=${encodeURIComponent(here)}` : '';
    return <Navigate to={`/change-password${q}`} replace />;
  }
  return <>{children}</>;
}

/** Signed in but not a member of this company -> Forbidden. */
export function RequireMember({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const companyId = useCompanyId();
  if (!canAccessCompany(user, companyId)) return <ForbiddenState />;
  return <>{children}</>;
}

/** Route-level permission guard (all permissions required). */
export function RequirePermission({ perm, children }: { perm: Permission | Permission[]; children: ReactNode }) {
  const { user } = useAuth();
  const companyId = useCompanyId();
  const perms = Array.isArray(perm) ? perm : [perm];
  if (!perms.every((p) => can(user, companyId, p))) return <ForbiddenState />;
  return <>{children}</>;
}
