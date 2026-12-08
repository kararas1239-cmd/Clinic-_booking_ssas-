import { useCallback, useEffect, useState } from 'react';
import { Bell, BellRing, Loader2, MessageSquare, Play, RefreshCw, Smartphone } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDate, formatTime } from '@/lib/utils';
import { runReminderDispatcher } from '@/lib/reminder-dispatcher';
import type { Appointment, ReminderChannel, ReminderLog, ReminderStatus, ScheduledReminder, Tenant } from '@/lib/types';

interface Props {
  tenant: Tenant;
}

const channelLabels: Record<ReminderChannel, string> = {
  whatsapp: 'واتساب',
  sms: 'رسالة نصية',
  email: 'بريد إلكتروني',
};

const statusLabels: Record<ReminderStatus, string> = {
  queued: 'في الانتظار',
  sent: 'أُرسلت',
  failed: 'فشلت',
};

const statusStyles: Record<ReminderStatus, string> = {
  queued: 'bg-amber-50 text-amber-700 border-amber-200',
  sent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  failed: 'bg-red-50 text-red-600 border-red-200',
};

function channelIcon(ch: string) {
  if (ch === 'whatsapp') return <MessageSquare className="w-4 h-4 text-emerald-600" />;
  if (ch === 'sms') return <Smartphone className="w-4 h-4 text-sky-600" />;
  return <Bell className="w-4 h-4 text-slate-500" />;
}

export default function RemindersView({ tenant }: Props) {
  const [reminders, setReminders] = useState<ScheduledReminder[]>([]);
  const [logs, setLogs] = useState<ReminderLog[]>([]);
  const [upcoming, setUpcoming] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [remRes, logRes, apptRes] = await Promise.all([
      supabase
        .from('reminders')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('scheduled_for', { ascending: false })
        .limit(100),
      supabase
        .from('reminder_logs')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('sent_at', { ascending: false })
        .limit(50),
      supabase
        .from('appointments')
        .select('*')
        .eq('tenant_id', tenant.id)
        .in('status', ['pending', 'confirmed'])
        .gte('start_time', new Date().toISOString())
        .order('start_time')
        .limit(10),
    ]);
    if (remRes.error) setError(remRes.error.message);
    else setReminders(remRes.data ?? []);
    if (logRes.error) setError(logRes.error.message);
    else setLogs(logRes.data ?? []);
    if (apptRes.error) setError(apptRes.error.message);
    else setUpcoming(apptRes.data ?? []);
    setLoading(false);
  }, [tenant.id]);

  useEffect(() => { load(); }, [load]);

  const runNow = async () => {
    setRunning(true);
    setResult(null);
    setError(null);
    const res = await runReminderDispatcher();
    if (res.ok) {
      setResult(`تمت معالجة ${res.processed ?? 0} ${res.processed === 1 ? 'تذكير' : 'تذكير'}.`);
      await load();
    } else {
      setError(res.error ?? 'تعذّر تشغيل المُرسِل.');
    }
    setRunning(false);
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">التذكيرات الآلية</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            تُجدول التذكيرات تلقائيًا قبل 24 ساعة وقبل ساعتين من كل موعد، وتُرسل عبر قناة {tenant.default_reminder_channel === 'both' ? 'واتساب والرسائل النصية' : tenant.default_reminder_channel === 'sms' ? 'الرسائل النصية' : tenant.default_reminder_channel === 'email' ? 'البريد الإلكتروني' : 'واتساب'}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors" aria-label="تحديث">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button" onClick={runNow} disabled={running}
            className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            تشغيل المُرسِل الآن
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        {[
          { label: 'تذكير قبل 24 ساعة', on: tenant.reminder_24h_enabled },
          { label: 'تذكير قبل ساعتين', on: tenant.reminder_2h_enabled },
        ].map((r) => (
          <div key={r.label} className={`rounded-xl border p-4 flex items-start gap-3 ${r.on ? 'border-teal-200 bg-teal-50/60' : 'border-slate-200 bg-white'}`}>
            <BellRing className={`w-5 h-5 mt-0.5 ${r.on ? 'text-teal-600' : 'text-slate-300'}`} />
            <div>
              <p className="font-medium text-slate-900 text-sm">{r.label}</p>
              <p className="text-sm text-slate-500">{r.on ? 'مفعّل' : 'معطّل — فعّله من الإعدادات'}</p>
            </div>
          </div>
        ))}
      </div>

      {result && <p className="mb-4 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{result}</p>}
      {error && <p className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <h3 className="font-semibold text-slate-900 text-sm">جدول الرسائل المُجدولة</h3>
          </div>
          {reminders.length === 0 ? (
            <div className="text-center py-14 text-slate-500">
              <Bell className="w-9 h-9 mx-auto mb-3 text-slate-300" />
              <p className="text-sm">لا توجد رسائل مجدولة بعد. تُضاف تلقائيًا عند كل حجز جديد.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs">
                    <th className="text-right font-medium px-4 py-2.5">القناة</th>
                    <th className="text-right font-medium px-4 py-2.5">الرقم المستهدف</th>
                    <th className="text-right font-medium px-4 py-2.5">الرسالة</th>
                    <th className="text-right font-medium px-4 py-2.5">موعد الإرسال</th>
                    <th className="text-right font-medium px-4 py-2.5">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reminders.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-2">
                          {channelIcon(r.channel)}
                          <span className="text-slate-800">{channelLabels[r.channel] ?? r.channel}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600" dir="ltr">{r.recipient}</td>
                      <td className="px-4 py-3 text-slate-600 max-w-xs">
                        <span className="block truncate">{r.message}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {formatDate(r.scheduled_for)} — {formatTime(r.scheduled_for)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-full border whitespace-nowrap ${statusStyles[r.status]}`}>
                          {statusLabels[r.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {upcoming.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xs font-semibold text-slate-500 mb-2">المواعيد القادمة في قائمة التذكيرات</h3>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
            {upcoming.map((a) => (
              <div key={a.id} className="px-4 py-3 flex items-center justify-between text-sm">
                <span className="text-slate-500">{formatDate(a.start_time)} — {formatTime(a.start_time)}</span>
                <span className="text-slate-800 font-medium">{a.client_name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {logs.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xs font-semibold text-slate-500 mb-2">سجل التذكيرات المُرسلة (البريد الإلكتروني)</h3>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
            {logs.slice(0, 10).map((l) => (
              <div key={l.id} className="px-4 py-2.5 flex items-center justify-between text-sm">
                <span className="text-xs text-slate-400">{formatDate(l.sent_at)} — {formatTime(l.sent_at)}</span>
                <span className="text-slate-700">{l.kind === 'confirmation' ? 'تأكيد حجز' : l.kind === 'reminder_24h' ? 'تذكير 24 ساعة' : 'تذكير ساعتين'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
