import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '@/lib/auth';
import { TenantProvider, useTenant } from '@/lib/tenant-context';
import AuthScreen from '@/pages/AuthScreen';
import OnboardingScreen from '@/pages/OnboardingScreen';
import PublicBookingPage from '@/pages/PublicBookingPage';
import Dashboard from '@/pages/Dashboard';
import LandingPage from '@/pages/LandingPage';

function Router() {
  const { session, loading } = useAuth();
  const { tenants, loading: tenantLoading } = useTenant();
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const parts = path.split('/').filter(Boolean);
  const onDashboard = parts[0] === 'dashboard';
  const slug = parts.length > 0 && !onDashboard ? parts[0] : null;

  if (slug) {
    return <PublicBookingPage slug={slug} />;
  }

  if (loading || tenantLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-400">جارٍ التحميل…</div>
    );
  }

  if (!session) {
    return onDashboard ? <AuthScreen /> : <LandingPage />;
  }

  if (tenants.length === 0) {
    return <OnboardingScreen />;
  }

  return <Dashboard />;
}

export default function App() {
  return (
    <AuthProvider>
      <TenantProvider>
        <Router />
      </TenantProvider>
    </AuthProvider>
  );
}
