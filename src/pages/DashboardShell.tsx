import { useMemo } from 'react';
import {
  CalendarClock, CalendarDays, Bell, Settings, Users, LogOut, HeartPulse, ExternalLink,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useTenant } from '@/lib/tenant-context';

export type DashboardTab = 'appointments' | 'calendar' | 'reminders' | 'services' | 'staff' | 'settings';

interface Props {
  tab: DashboardTab;
  onTab: (t: DashboardTab) => void;
  children: React.ReactNode;
}

const tabs: Array<{ id: DashboardTab; label: string; icon: typeof CalendarDays }> = [
  { id: 'appointments', label: 'المواعيد', icon: CalendarClock },
  { id: 'calendar', label: 'التقويم', icon: CalendarDays },
  { id: 'reminders', label: 'التذكيرات', icon: Bell },
  { id: 'services', label: 'الخدمات', icon: Settings },
  { id: 'staff', label: 'الفريق', icon: Users },
  { id: 'settings', label: 'الإعدادات', icon: ExternalLink },
];

export default function DashboardShell({ tab, onTab, children }: Props) {
  const { signOut, user } = useAuth();
  const { tenant, tenants, setTenant } = useTenant();

  const bookingUrl = useMemo(
    () => `${window.location.origin}/${tenant?.slug ?? ''}`,
    [tenant?.slug],
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className="hidden md:flex w-60 flex-col border-l border-slate-200 bg-white">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-slate-900 text-sm truncate">{tenant?.name ?? 'كلينك بوك'}</p>
              <p className="text-xs text-slate-400">لوحة تحكم الأعمال</p>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onTab(id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                tab === id ? 'bg-teal-50 text-teal-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5" />
              {label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-100 space-y-2">
          {tenant && (
            <a
              href={`/${tenant.slug}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <ExternalLink className="w-5 h-5" />
              عرض صفحة الحجز
            </a>
          )}
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="md:hidden sticky top-0 z-10 bg-white border-b border-slate-200">
          <div className="px-4 py-3 flex items-center justify-between">
            <button type="button" onClick={signOut} className="text-sm text-slate-500 hover:text-slate-800">تسجيل الخروج</button>
            <div className="flex items-center gap-2">
              <select
                value={tenant?.id ?? ''}
                onChange={(e) => {
                  const t = tenants.find((x) => x.id === e.target.value);
                  if (t) setTenant(t);
                }}
                className="text-sm font-medium text-slate-900 bg-transparent focus:outline-none"
              >
                {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center">
                <HeartPulse className="w-4 h-4" />
              </div>
            </div>
          </div>
          <nav className="flex overflow-x-auto px-2 pb-2 gap-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onTab(id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === id ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </nav>
        </header>

        <header className="hidden md:flex sticky top-0 z-10 bg-white/85 backdrop-blur border-b border-slate-200 px-8 py-4 items-center justify-between">
          <div className="flex items-center gap-3">
            {tenants.length > 1 ? (
              <select
                value={tenant?.id ?? ''}
                onChange={(e) => {
                  const t = tenants.find((x) => x.id === e.target.value);
                  if (t) setTenant(t);
                }}
                className="text-lg font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
              >
                {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            ) : (
              <h1 className="text-lg font-semibold text-slate-900">{tenant?.name}</h1>
            )}
          </div>
          <div className="flex items-center gap-3">
            <a
              href={bookingUrl}
              target="_blank"
              rel="noreferrer"
              dir="ltr"
              className="text-sm text-slate-500 hover:text-slate-800 transition-colors hidden lg:block"
            >
              {bookingUrl.replace(/^https?:\/\//, '')}
            </a>
            {user && (
              <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-xs font-semibold" title={user.email ?? ''}>
                {(user.email ?? '?')[0]?.toUpperCase()}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
