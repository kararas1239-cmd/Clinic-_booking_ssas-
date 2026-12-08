import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, Loader2, Plus, Search, XCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDate, formatPrice, formatTime, isSameDay, toDateInputValue } from '@/lib/utils';
import { addLocalAppointment, getLocalWorkspacesForUser, updateLocalAppointmentStatus } from '@/lib/local-workspace';
import { useAuth } from '@/lib/auth';
import type { Appointment, AppointmentStatus, Service, StaffMember } from '@/lib/types';
import type { DashboardStats } from '@/lib/types';

interface Props {
  tenantId: string;
  stats: DashboardStats | null;
  onCreate: () => void;
}

const statusStyles: Record<AppointmentStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-red-50 text-red-600 border-red-200',
  completed: 'bg-slate-100 text-slate-600 border-slate-200',
};

const statusLabels: Record<AppointmentStatus, string> = {
  pending: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
  cancelled: 'ملغي',
  completed: 'مكتمل',
};

export default function AppointmentsView({ tenantId, stats, onCreate }: Props) {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AppointmentStatus>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const localBundle = getLocalWorkspacesForUser(user?.id ?? '').find((w) => w.tenant.id === tenantId);
    if (localBundle) {
      setAppointments(localBundle.appointments);
      setLoading(false);
      return;
    }
    const { data, error: err } = await supabase
      .from('appointments')
      .select('*, service:services(*), staff:staff_members(*)')
      .eq('tenant_id', tenantId)
      .gte('start_time', new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString())
      .order('start_time', { ascending: true });
    if (err) setError(err.message);
    else setAppointments((data as unknown as Appointment[]) ?? []);
    setLoading(false);
  }, [tenantId, user]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = async (appt: Appointment, status: AppointmentStatus) => {
    setAppointments((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status } : a)));
    const localBundle = getLocalWorkspacesForUser(user?.id ?? '').find((w) => w.tenant.id === tenantId);
    if (localBundle) {
      updateLocalAppointmentStatus(tenantId, appt.id, status);
      return;
    }
    const { error: err } = await supabase.from('appointments').update({ status }).eq('id', appt.id);
    if (err) {
      setError(err.message);
      load();
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return appointments.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      const svc = a.service?.name ?? '';
      const stf = a.staff?.name ?? '';
      return (
        a.client_name.toLowerCase().includes(q) ||
        a.client_email.toLowerCase().includes(q) ||
        svc.toLowerCase().includes(q) ||
        stf.toLowerCase().includes(q)
      );
    });
  }, [appointments, query, statusFilter]);

  const grouped = useMemo(() => {
    const groups = new Map<string, Appointment[]>();
    for (const a of filtered) {
      const key = toDateInputValue(new Date(a.start_time));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(a);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">المواعيد</h2>
          <p className="text-sm text-slate-500 mt-0.5">إدارة الحجوزات: تأكيد أو إلغاء، ومتابعة الحالة.</p>
        </div>
        <button type="button" onClick={onCreate} className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> موعد جديد
        </button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: 'اليوم', value: stats.todayCount },
            { label: 'القادمة', value: stats.upcomingCount },
            { label: 'بانتظار التأكيد', value: stats.pendingCount },
            { label: 'خلال 7 أيام', value: stats.weekCount },
          ].map((s) => (
            <div key={s.label} className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{s.label}</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{s.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث باسم العميل أو الخدمة أو مقدم الخدمة…"
            className="w-full pr-9 pl-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
          />
        </div>
        <select
          value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="px-3 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="all">جميع الحالات</option>
          <option value="pending">بانتظار التأكيد</option>
          <option value="confirmed">مؤكد</option>
          <option value="completed">مكتمل</option>
          <option value="cancelled">ملغي</option>
        </select>
      </div>

      {error && <p className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : grouped.length === 0 ? (
        <div className="text-center py-20 text-slate-500 bg-white rounded-2xl border border-slate-200">
          <Clock3 className="w-10 h-10 mx-auto mb-3 text-slate-300" />
          <p className="font-medium text-slate-700">لا توجد مواعيد بعد</p>
          <p className="text-sm mt-1">شارك صفحة الحجز لتبدأ باستقبال الحجوزات.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(([day, appts]) => (
            <div key={day}>
              <h3 className="text-xs font-semibold text-slate-500 mb-2">
                {isSameDay(new Date(), new Date(appts[0].start_time)) ? 'اليوم' : formatDate(appts[0].start_time)}
              </h3>
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                {appts.map((a) => (
                  <div key={a.id} className="p-4 flex flex-col lg:flex-row lg:items-center gap-3">
                    <div className="flex items-center gap-4 lg:w-56 shrink-0">
                      <div className="text-center">
                        <p className="text-sm font-semibold text-slate-900">{formatTime(a.start_time)}</p>
                        <p className="text-xs text-slate-400">{a.service?.duration_minutes ?? 30} دقيقة</p>
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">{a.client_name}</p>
                        <p className="text-xs text-slate-500 truncate" dir="ltr">{a.client_email}</p>
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-slate-800">{a.service?.name ?? 'موعد'}</p>
                      <p className="text-xs text-slate-500">
                        {a.staff?.name ?? 'أي مقدم خدمة'} · {formatPrice(a.service?.price_cents ?? 0)}
                        {a.notes ? ` · "${a.notes}"` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${statusStyles[a.status]}`}>{statusLabels[a.status]}</span>
                      {a.status === 'pending' && (
                        <>
                          <button type="button" onClick={() => updateStatus(a, 'confirmed')} title="تأكيد" className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 transition-colors">
                            <CheckCircle2 className="w-5 h-5" />
                          </button>
                          <button type="button" onClick={() => updateStatus(a, 'cancelled')} title="إلغاء" className="p-1.5 rounded-md text-red-500 hover:bg-red-50 transition-colors">
                            <XCircle className="w-5 h-5" />
                          </button>
                        </>
                      )}
                      {a.status === 'confirmed' && (
                        <button type="button" onClick={() => updateStatus(a, 'completed')} title="تم الموعود" className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 transition-colors">
                          <CheckCircle2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
