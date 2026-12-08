import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck, CalendarDays, Check, ChevronLeft, Clock, Loader2, MapPin,
  Phone, Stethoscope, User,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  formatPrice, formatTime, formatDateShort, generateSlots, toDateInputValue,
} from '@/lib/utils';
import { queueRemindersForAppointment } from '@/lib/reminder-dispatcher';
import type { BookingView, Service, StaffMember, Tenant } from '@/lib/types';

interface Props {
  tenant: Tenant;
  services: Service[];
  staff: StaffMember[];
}

type Step = 'service' | 'staff' | 'time' | 'details' | 'done';

const inputCls = 'w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500';

export default function BookingWidget({ tenant, services, staff }: Props) {
  const activeServices = useMemo(() => services.filter((s) => s.is_active), [services]);
  const activeStaff = useMemo(() => staff.filter((s) => s.is_active), [staff]);

  const [step, setStep] = useState<Step>('service');
  const [service, setService] = useState<Service | null>(null);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [dateStr, setDateStr] = useState(toDateInputValue(new Date()));
  const [booked, setBooked] = useState<Date[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slot, setSlot] = useState<Date | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosenStaff = activeStaff.find((s) => s.id === staffId) ?? null;

  useEffect(() => {
    if (!service || !dateStr) return;
    let cancelled = false;
    setLoadingSlots(true);
    supabase
      .rpc('get_booked_slots', { p_tenant_id: tenant.id, p_date: dateStr })
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err) {
          setBooked([]);
        } else {
          const bookedSet = new Set(((data as unknown as string[]) ?? []).map((d) => new Date(d).getTime()));
          setBooked(Array.from(bookedSet).map((t) => new Date(t)));
        }
        setLoadingSlots(false);
      });
    return () => { cancelled = true; };
  }, [tenant.id, service, dateStr]);

  const slots = useMemo(() => (service ? generateSlots(tenant, dateStr) : []), [tenant, dateStr, service]);

  const available = useMemo(
    () => slots.filter((s) => s.getTime() > Date.now() && !booked.some((b) => Math.abs(b.getTime() - s.getTime()) < 60_000)),
    [slots, booked],
  );

  const submit = async () => {
    if (!service || !slot || !name.trim() || !email.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const { data: appt, error: err } = await supabase.from('appointments').insert({
        tenant_id: tenant.id,
        service_id: service.id,
        staff_id: staffId,
        client_name: name.trim(),
        client_email: email.trim(),
        client_phone: phone.trim(),
        notes: notes.trim() || null,
        start_time: slot.toISOString(),
        status: 'pending',
      })
      .select('id')
      .single();
      if (err) throw err;

      // Schedule the WhatsApp/SMS reminders for this booking (best-effort).
      try {
        await queueRemindersForAppointment({
          tenant,
          appointmentId: appt.id,
          clientName: name.trim(),
          clientPhone: phone.trim() || null,
          clientEmail: email.trim(),
          serviceName: service.name,
          startTimeIso: slot.toISOString(),
        });
      } catch (qErr) {
        console.error('[booking] reminder scheduling failed:', qErr);
      }

      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إرسال الحجز. حاول مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setStep('service');
    setService(null);
    setStaffId(null);
    setSlot(null);
    setName(''); setEmail(''); setPhone(''); setNotes('');
    setError(null);
  };

  if (activeServices.length === 0) {
    return (
      <div className="text-center py-16 text-slate-500">
        <Stethoscope className="w-10 h-10 mx-auto mb-3 text-slate-300" />
        <p>لم تنشر هذا النشاط التجاري أي خدمات قابلة للحجز بعد.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/5 overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-4 border-b border-slate-100 bg-slate-50/60 text-sm">
        {(['service', 'staff', 'time', 'details'] as Step[]).map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            {i > 0 && <ChevronLeft className="w-3.5 h-3.5 text-slate-300" />}
            <button
              type="button"
              onClick={() => { if (['service', 'staff', 'time'].includes(s)) setStep(s); }}
              disabled={!['service', 'staff', 'time'].includes(s) || (s === 'time' && !service) || (s === 'staff' && !service)}
              className={`transition-colors ${
                step === s ? 'text-teal-700 font-semibold' : 'text-slate-400 hover:text-slate-600'
              } disabled:cursor-not-allowed`}
            >
              {s === 'service' ? 'الخدمة' : s === 'staff' ? 'مقدم الخدمة' : s === 'time' ? 'الوقت' : 'البيانات'}
            </button>
          </div>
        ))}
        {step === 'done' && <span className="text-teal-700 font-semibold mr-auto flex items-center gap-1"><Check className="w-4 h-4" /> تم الحجز</span>}
      </div>

      <div className="p-6 sm:p-8">
        {step === 'service' && (
          <div className="space-y-3">
            <h3 className="font-semibold text-slate-900 text-lg mb-4">اختر الخدمة</h3>
            {activeServices.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => { setService(s); setStep(activeStaff.length > 0 ? 'staff' : 'time'); }}
                className="w-full text-right p-4 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/50 transition-colors group"
              >
                <div className="flex items-center justify-between gap-4">
                  <span className="font-semibold text-slate-900 whitespace-nowrap">{formatPrice(s.price_cents)}</span>
                  <div>
                    <p className="font-medium text-slate-900 group-hover:text-teal-700">{s.name}</p>
                    {s.description && <p className="text-sm text-slate-500 mt-0.5">{s.description}</p>}
                    <p className="text-xs text-slate-400 mt-1.5 flex items-center gap-1"><Clock className="w-3 h-3" /> {s.duration_minutes} دقيقة</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {step === 'staff' && (
          <div className="space-y-3">
            <h3 className="font-semibold text-slate-900 text-lg mb-4">اختر مقدم الخدمة</h3>
            <button
              type="button"
              onClick={() => { setStaffId(null); setStep('time'); }}
              className="w-full text-right p-4 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/50 transition-colors flex items-center gap-3"
            >
              <div className="text-right">
                <p className="font-medium text-slate-900">أول موعد متاح</p>
                <p className="text-sm text-slate-500">أي مقدم خدمة</p>
              </div>
              <span className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mr-auto"><User className="w-5 h-5 text-slate-400" /></span>
            </button>
            {activeStaff.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => { setStaffId(s.id); setStep('time'); }}
                className="w-full text-right p-4 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/50 transition-colors flex items-center gap-3"
              >
                <div className="text-right">
                  <p className="font-medium text-slate-900">{s.name}</p>
                  {s.specialty && <p className="text-sm text-slate-500">{s.specialty}</p>}
                </div>
                <span className="w-10 h-10 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-semibold mr-auto">
                  {s.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
                </span>
              </button>
            ))}
          </div>
        )}

        {step === 'time' && service && (
          <div>
            <h3 className="font-semibold text-slate-900 text-lg mb-4">اختر الوقت</h3>
            <div className="flex items-center gap-2 text-sm text-slate-600 mb-5">
              <CalendarDays className="w-4 h-4 text-teal-600" />
              <span>{service.name}</span>
              {chosenStaff && <><span className="text-slate-300">·</span><span>مع {chosenStaff.name}</span></>}
            </div>
            <label htmlFor="booking-date" className="block text-sm font-medium text-slate-700 mb-1.5">التاريخ</label>
            <input
              id="booking-date" type="date" dir="rtl" value={dateStr}
              min={toDateInputValue(new Date())}
              onChange={(e) => { setDateStr(e.target.value); setSlot(null); }}
              className={`${inputCls} mb-5 max-w-xs`}
            />
            {loadingSlots ? (
              <div className="flex items-center gap-2 text-slate-500 py-8 justify-center"><Loader2 className="w-5 h-5 animate-spin" /> جارٍ التحقق من المواعيد المتاحة…</div>
            ) : available.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">لا توجد مواعيد متاحة في هذا اليوم — يرجى اختيار يوم آخر.</p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {available.map((s) => (
                  <button
                    key={s.toISOString()}
                    type="button"
                    onClick={() => setSlot(s)}
                    className={`py-2.5 rounded-lg text-sm font-medium border transition-colors ${
                      slot?.getTime() === s.getTime()
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'border-slate-200 text-slate-700 hover:border-teal-400 hover:bg-teal-50'
                    }`}
                  >
                    {formatTime(s.toISOString())}
                  </button>
                ))}
              </div>
            )}
            {slot && (
              <button
                type="button"
                onClick={() => setStep('details')}
                className="mt-6 w-full sm:w-auto px-6 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-lg transition-colors"
              >
                متابعة
              </button>
            )}
          </div>
        )}

        {step === 'details' && service && slot && (
          <form
            onSubmit={(e) => { e.preventDefault(); submit(); }}
            className="space-y-4"
          >
            <h3 className="font-semibold text-slate-900 text-lg">بياناتك</h3>
            <div className="rounded-xl bg-teal-50 border border-teal-100 p-4 text-sm text-slate-700 space-y-1">
              <p className="font-medium text-teal-900">{service.name}</p>
              <p>{formatDateShort(slot)} الساعة {formatTime(slot.toISOString())}</p>
              {chosenStaff && <p>مع {chosenStaff.name}</p>}
              <p className="font-semibold text-teal-800">{formatPrice(service.price_cents)}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="c-name" className="block text-sm font-medium text-slate-700 mb-1.5">الاسم الكامل</label>
                <input id="c-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: سارة أحمد" className={inputCls} />
              </div>
              <div>
                <label htmlFor="c-email" className="block text-sm font-medium text-slate-700 mb-1.5">البريد الإلكتروني</label>
                <input id="c-email" type="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@example.com" className={inputCls} />
              </div>
            </div>
            <div>
              <label htmlFor="c-phone" className="block text-sm font-medium text-slate-700 mb-1.5">رقم الهاتف (اختياري)</label>
              <input id="c-phone" type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05xxxxxxxx" required className={inputCls} />
            </div>
            <div>
              <label htmlFor="c-notes" className="block text-sm font-medium text-slate-700 mb-1.5">ملاحظات (اختياري)</label>
              <textarea id="c-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="هل هناك ما يجب أن يعرفه مقدم الخدمة؟" className={inputCls} />
            </div>
            {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button type="button" onClick={() => setStep('time')} className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 transition-colors">رجوع</button>
              <button type="submit" disabled={submitting} className="flex-1 flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg transition-colors">
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                تأكيد الحجز
              </button>
            </div>
          </form>
        )}

        {step === 'done' && (
          <div className="text-center py-10">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 mb-4">
              <BadgeCheck className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-semibold text-slate-900">تم حجز موعدك بنجاح!</h3>
            <p className="text-slate-500 mt-2 max-w-sm mx-auto">
              سجّلنا تأكيد الحجز وسنرسل لك تذكيرًا قبل موعدك.
            </p>
            <button type="button" onClick={reset} className="mt-6 px-6 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-lg transition-colors">
              حجز موعد آخر
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
