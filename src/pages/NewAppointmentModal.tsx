import { buildAppointmentWhatsAppUrl } from "../lib/whatsapp";
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatPrice, toDateInputValue } from '@/lib/utils';
import type { Service, StaffMember, Tenant } from '@/lib/types';

interface Props {
  tenant: Tenant;
  services: Service[];
  staff: StaffMember[];
  defaultDate?: Date;
  onClose: () => void;
  onSaved: () => void;
}

const inputCls = 'w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500';

export default function NewAppointmentModal({ tenant, services, staff, defaultDate, onClose, onSaved }: Props) {
  const activeServices = useMemo(() => services.filter((s) => s.is_active), [services]);
  const [serviceId, setServiceId] = useState(activeServices[0]?.id ?? '');
  const [staffId, setStaffId] = useState<string>('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(toDateInputValue(defaultDate ?? new Date()));
  const [time, setTime] = useState('09:00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!serviceId && activeServices.length > 0) setServiceId(activeServices[0].id);
  }, [activeServices, serviceId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const start = new Date(`${date}T${time}:00`);
      const { error: err } = await supabase.from('appointments').insert({
        tenant_id: tenant.id,
        service_id: serviceId || null,
        staff_id: staffId || null,
        client_name: clientName.trim(),
        client_email: clientEmail.trim(),
        client_phone: clientPhone.trim() || null,
        notes: notes.trim() || null,
        start_time: start.toISOString(),
        status: 'confirmed',
      });
      if (err) throw err;
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ الموعد.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-slate-100 sticky top-0 bg-white rounded-t-2xl">
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
          <h3 className="font-semibold text-slate-900 text-lg">موعد جديد</h3>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <div>
            <label htmlFor="na-service" className="block text-sm font-medium text-slate-700 mb-1.5">الخدمة</label>
            <select id="na-service" value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={inputCls} required>
              {activeServices.map((s) => (
                <option key={s.id} value={s.id}>{s.name} · {formatPrice(s.price_cents)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="na-staff" className="block text-sm font-medium text-slate-700 mb-1.5">مقدم الخدمة</label>
            <select id="na-staff" value={staffId} onChange={(e) => setStaffId(e.target.value)} className={inputCls}>
              <option value="">أي مقدم خدمة</option>
              {staff.filter((s) => s.is_active).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="na-date" className="block text-sm font-medium text-slate-700 mb-1.5">التاريخ</label>
              <input id="na-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="na-time" className="block text-sm font-medium text-slate-700 mb-1.5">الوقت</label>
              <input id="na-time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="na-name" className="block text-sm font-medium text-slate-700 mb-1.5">اسم العميل</label>
              <input id="na-name" required value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="سارة أحمد" className={inputCls} />
            </div>
            <div>
              <label htmlFor="na-email" className="block text-sm font-medium text-slate-700 mb-1.5">بريد العميل</label>
              <input id="na-email" type="email" dir="ltr" required value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder="jane@example.com" className={inputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="na-phone" className="block text-sm font-medium text-slate-700 mb-1.5">الهاتف (اختياري)</label>
            <input id="na-phone" type="tel" dir="ltr" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="na-notes" className="block text-sm font-medium text-slate-700 mb-1.5">ملاحظات (اختياري)</label>
            <textarea id="na-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
          </div>
          {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={busy} className="flex-1 flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg transition-colors">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              حفظ الموعد
            </button>
            <button type="button" onClick={onClose} className="flex-1 px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 transition-colors">إلغاء</button>
          </div>
        </form>
      </div>
    </div>
  );
}
