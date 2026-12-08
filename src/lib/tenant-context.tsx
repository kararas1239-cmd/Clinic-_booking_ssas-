import { createContext, useContext, useCallback, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { useAuth } from './auth';
import { getLocalWorkspacesForUser } from './local-workspace';
import type { StaffMember, Tenant } from './types';

interface TenantContextValue {
  tenants: Tenant[];
  tenant: Tenant | null;
  memberships: StaffMember[];
  loading: boolean;
  error: string | null;
  setTenant: (t: Tenant) => void;
  refresh: () => Promise<void>;
}

const TenantContext = createContext<TenantContextValue>({
  tenants: [],
  tenant: null,
  memberships: [],
  loading: true,
  error: null,
  setTenant: () => {},
  refresh: async () => {},
});

export function TenantProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [memberships, setMemberships] = useState<StaffMember[]>([]);
  const [tenant, setTenantState] = useState<Tenant | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setTenants([]);
      setMemberships([]);
      setTenantState(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    const local = getLocalWorkspacesForUser(user.id);
    const { data, error: err } = await supabase
      .from('staff_members')
      .select('*, tenant:tenants(*)')
      .eq('user_id', user.id)
      .order('created_at');

    if (err) {
      setError(err.message);
      setMemberships([]);
      setTenants(local.map((w) => w.tenant));
      setTenantState((prev) => {
        if (prev) return prev;
        return local[0]?.tenant ?? null;
      });
    } else {
      const rows = (data ?? []) as Array<StaffMember & { tenant: Tenant | null }>;
      const ms = rows.map((r) => ({ ...r, tenant: undefined }));
      setMemberships(ms);
      const remote = rows.map((r) => r.tenant).filter((t): t is Tenant => Boolean(t));
      const all = [...remote, ...local.map((w) => w.tenant)];
      setTenants(all);
      setTenantState((prev) => (prev && all.some((t) => t.id === prev.id) ? prev : all[0] ?? null));
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const setTenant = useCallback((t: Tenant) => setTenantState(t), []);

  return (
    <TenantContext.Provider value={{ tenants, tenant, memberships, loading, error, setTenant, refresh: load }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  return useContext(TenantContext);
}
