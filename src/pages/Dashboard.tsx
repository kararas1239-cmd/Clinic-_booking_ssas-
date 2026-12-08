import { useCallback, useEffect, useMemo, useState } from 'react';
import DashboardShell, { type DashboardTab } from './DashboardShell';
import AppointmentsView from './AppointmentsView';
import CalendarView from './CalendarView';
import RemindersView from './RemindersView';
import ServicesView from './ServicesView';
import StaffView from './StaffView';
import SettingsView from './SettingsView';
import NewAppointmentModal from './NewAppointmentModal';
import { useTenant } from '@/lib/tenant-context';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { isSameDay, toDateInputValue } from '@/lib/utils';
import { getLocalWorkspacesForUser } from '@/lib/local-workspace';
import type { Appointment, DashboardStats, Service, StaffMember } from '@/lib/types';

export default function Dashboard() {
  const { user } = useAuth();
  const { tenant, tenants, loading: tenantLoading, refresh } = useTenant();
  const [tab, setTab] = useState<DashboardTab>('appointments');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState<Date | undefined>(undefined);

  const loadCore = useCallback(async () => {
    if (!tenant) return;
    const localBundle = getLocalWorkspacesForUser(user?.id ?? '').find((w) => w.tenant.id === tenant.id);
    if (localBundle) {
      setAppointments(localBundle.appointments);
      setServices(localBundle.services);
      setStaff(localBundle.staff);
      return;
    }
    const [apptRes, svcRes, staffRes] = await Promise.all([
      supabase
        .from('appointments')
        .select('*, service:services(*), staff:staff_members(*)')
        .eq('tenant_id', tenant.id)
        .gte('start_time', new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString())
        .order('start_time', { ascending: true }),
      supabase.from('services').select('*').eq('tenant_id', tenant.id),
      supabase.from('staff_members').select('*').eq('tenant_id', tenant.id),
    ]);
    setAppointments((apptRes.data as unknown as Appointment[]) ?? []);
    setServices(svcRes.data ?? []);
    setStaff(staffRes.data ?? []);
  }, [tenant, user]);

  useEffect(() => { loadCore(); }, [loadCore]);

  const stats: DashboardStats | null = useMemo(() => {
    if (!appointments) return null;
    const now = new Date();
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
    const active = appointments.filter((a) => a.status === 'pending' || a.status === 'confirmed');
    return {
      todayCount: active.filter((a) => isSameDay(new Date(a.start_time), now)).length,
      upcomingCount: active.filter((a) => new Date(a.start_time) > now).length,
      pendingCount: appointments.filter((a) => a.status === 'pending').length,
      weekCount: active.filter((a) => {
        const t = new Date(a.start_time);
        return t > now && t <= weekFromNow;
      }).length,
    };
  }, [appointments]);

  if (tenantLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-400">جارٍ التحميل…</div>
    );
  }

  if (!tenant) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <p className="text-slate-700 font-medium">لا توجد مساحة عمل مرتبطة بهذا الحساب.</p>
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="mt-4 text-sm text-teal-700 hover:underline"
        >
          تسجيل الخروج
        </button>
      </div>
    );
  }

  return (
    <>
      <DashboardShell tab={tab} onTab={setTab}>
        {tenants.length === 0 && (
          <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
            هذا الحساب غير مرتبط بمساحة عمل بعد. تواصل مع الدعم إذا كنت تعتقد أن هذا خطأ.
          </div>
        )}
        {tab === 'appointments' && (
          <AppointmentsView tenantId={tenant.id} stats={stats} onCreate={() => { setModalDate(undefined); setModalOpen(true); }} />
        )}
        {tab === 'calendar' && (
          <CalendarView
            appointments={appointments}
            onDayClick={(d) => { setModalDate(d); setModalOpen(true); }}
          />
        )}
        {tab === 'reminders' && <RemindersView tenant={tenant} />}
        {tab === 'services' && <ServicesView tenantId={tenant.id} />}
        {tab === 'staff' && <StaffView tenantId={tenant.id} />}
        {tab === 'settings' && <SettingsView tenant={tenant} onUpdated={refresh} />}
      </DashboardShell>

      {modalOpen && tenant && (
        <NewAppointmentModal
          tenant={tenant}
          services={services}
          staff={staff}
          defaultDate={modalDate}
          onClose={() => setModalOpen(false)}
          onSaved={() => { setModalOpen(false); loadCore(); }}
        />
      )}
    </>
  );
}
