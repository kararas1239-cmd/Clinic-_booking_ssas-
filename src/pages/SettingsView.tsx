import { useState, type FormEvent } from 'react';
import { Copy, Check, Loader2, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { DEFAULT_TEMPLATE_24H, DEFAULT_TEMPLATE_2H, sendTestReminder, type DispatchResult } from '@/lib/reminder-dispatcher';
import type { DefaultReminderChannel, Tenant } from '@/lib/types';

interface Props {
  tenant: Tenant;
  onUpdated: () => void;
}

const inputCls = 'w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500';

export default function SettingsView({ tenant, onUpdated }: Props) {
  const [name, setName] = useState(tenant.name);
  const [description, setDescription] = useState(tenant.description ?? '');
  const [phone, setPhone] = useState(tenant.phone ?? '');
  const [address, setAddress] = useState(tenant.address ?? '');
  const [openTime, setOpenTime] = useState(tenant.open_time);
  const [closeTime, setCloseTime] = useState(tenant.close_time);
  const [slotMinutes, setSlotMinutes] = useState(tenant.slot_minutes);
  const [reminder24h, setReminder24h] = useState(tenant.reminder_24h_enabled);
  const [reminder2h, setReminder2h] = useState(tenant.reminder_2h_enabled);
  const [defaultChannel, setDefaultChannel] = useState<DefaultReminderChannel>(tenant.default_reminder_channel ?? 'whatsapp');
  const [template24h, setTemplate24h] = useState(tenant.reminder_template_24h || DEFAULT_TEMPLATE_24H);
  const [template2h, setTemplate2h] = useState(tenant.reminder_template_2h || DEFAULT_TEMPLATE_2H);
  const [testPhone, setTestPhone] = useState(tenant.test_phone ?? '');
  const [testBusy, setTestBusy] = useState(false);
  const [testResults, setTestResults] = useState<DispatchResult[] | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const bookingUrl = `${window.location.origin}/${tenant.slug}`;

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(bookingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('تعذّر نسخ الرابط. يرجى نسخه يدويًا.');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (closeTime <= openTime) {
      setError('يجب أن يكون وقت الإغلاق بعد وقت الافتتاح.');
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await supabase
        .from('tenants')
        .update({
          name: name.trim(),
          description: description.trim() || null,
          phone: phone.trim() || null,
          address: address.trim() || null,
          open_time: openTime,
          close_time: closeTime,
          slot_minutes: slotMinutes,
          reminder_24h_enabled: reminder24h,
          reminder_2h_enabled: reminder2h,
          default_reminder_channel: defaultChannel,
          reminder_template_24h: template24h.trim() || null,
          reminder_template_2h: template2h.trim() || null,
          test_phone: testPhone.trim() || null,
        })
        .eq('id', tenant.id);
      if (err) throw err;
      setSaved(true);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ الإعدادات.');
    } finally {
      setBusy(false);
    }
  };

  const runTest = async () => {
    setTestError(null);
    setTestResults(null);
    if (!testPhone.trim()) {
      setTestError('أدخل رقم هاتفًا للتجربة أولًا.');
      return;
    }
    setTestBusy(true);
    try {
      const preview: Tenant = { ...tenant, default_reminder_channel: defaultChannel, reminder_template_24h: template24h };
      const results = await sendTestReminder(preview, testPhone.trim());
      setTestResults(results);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'تعذّر إرسال رسالة التجربة.');
    } finally {
      setTestBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <h2 className="text-2xl font-bold text-slate-900">الإعدادات</h2>
      <p className="text-sm text-slate-500 mt-0.5 mb-6">ملفك العام، ساعات الحجز، وتفضيلات التذكيرات.</p>

      <div className="bg-teal-50 border border-teal-200 rounded-xl p-5 mb-6">
        <p className="text-sm font-medium text-teal-900">صفحة الحجز الخاصة بك</p>
        <p className="text-sm text-teal-800/80 mt-0.5 mb-3">شارك هذا الرابط مع العملاء — لا يحتاجون لتسجيل الدخول للحجز.</p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={copyUrl} className="p-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition-colors" aria-label="نسخ رابط الحجز">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          </button>
          <code dir="ltr" className="flex-1 text-xs bg-white border border-teal-200 rounded-lg px-3 py-2.5 text-slate-700 truncate text-left">{bookingUrl}</code>
        </div>
      </div>

      <form onSubmit={submit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h3 className="font-semibold text-slate-900 text-sm">ملف النشاط التجاري</h3>
        <div>
          <label htmlFor="set-name" className="block text-sm font-medium text-slate-700 mb-1.5">اسم النشاط التجاري</label>
          <input id="set-name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="set-desc" className="block text-sm font-medium text-slate-700 mb-1.5">الوصف</label>
          <textarea id="set-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-phone" className="block text-sm font-medium text-slate-700 mb-1.5">الهاتف</label>
            <input id="set-phone" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="set-address" className="block text-sm font-medium text-slate-700 mb-1.5">العنوان</label>
            <input id="set-address" value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} />
          </div>
        </div>

        <h3 className="font-semibold text-slate-900 text-sm pt-2">ساعات الحجز</h3>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label htmlFor="set-open" className="block text-sm font-medium text-slate-700 mb-1.5">الافتتاح</label>
            <input id="set-open" type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="set-close" className="block text-sm font-medium text-slate-700 mb-1.5">الإغلاق</label>
            <input id="set-close" type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="set-slot" className="block text-sm font-medium text-slate-700 mb-1.5">المدة (دقيقة)</label>
            <select id="set-slot" value={slotMinutes} onChange={(e) => setSlotMinutes(Number(e.target.value))} className={inputCls}>
              {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>

        <h3 className="font-semibold text-slate-900 text-sm pt-2">التذكيرات</h3>
        <div>
          <label htmlFor="set-channel" className="block text-sm font-medium text-slate-700 mb-1.5">قناة التذكير الافتراضية</label>
          <select
            id="set-channel"
            value={defaultChannel}
            onChange={(e) => setDefaultChannel(e.target.value as DefaultReminderChannel)}
            className={inputCls}
          >
            <option value="whatsapp">واتساب</option>
            <option value="sms">رسالة نصية</option>
            <option value="both">واتساب + رسالة نصية</option>
            <option value="email">بريد إلكتروني</option>
          </select>
        </div>
        {[
          { label: 'تذكير قبل 24 ساعة', desc: 'رسالة للعميل قبل موعده بيوم.', value: reminder24h, set: setReminder24h },
          { label: 'تذكير قبل ساعتين', desc: 'رسالة للعميل قبل موعده بوقت قصير.', value: reminder2h, set: setReminder2h },
        ].map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4 py-2">
            <button
              type="button"
              onClick={() => r.set(!r.value)}
              className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${r.value ? 'bg-teal-600' : 'bg-slate-300'}`}
              aria-label={`تفعيل ${r.label}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${r.value ? 'translate-x-4' : ''}`} />
            </button>
            <div>
              <p className="text-sm font-medium text-slate-900">{r.label}</p>
              <p className="text-xs text-slate-500">{r.desc}</p>
            </div>
          </div>
        ))}

        <div className="space-y-4 pt-2">
          <div>
            <label htmlFor="tpl-24h" className="block text-sm font-medium text-slate-700 mb-1.5">نص تذكير 24 ساعة</label>
            <textarea id="tpl-24h" rows={2} value={template24h} onChange={(e) => setTemplate24h(e.target.value)} className={`${inputCls} leading-relaxed`} />
            <p className="text-xs text-slate-400 mt-1">المتغيرات المتاحة: <code dir="ltr" className="bg-slate-100 px-1 rounded">{'{{customer_name}}'}</code> <code dir="ltr" className="bg-slate-100 px-1 rounded">{'{{clinic_name}}'}</code> <code dir="ltr" className="bg-slate-100 px-1 rounded">{'{{service_name}}'}</code> <code dir="ltr" className="bg-slate-100 px-1 rounded">{'{{date}}'}</code> <code dir="ltr" className="bg-slate-100 px-1 rounded">{'{{time}}'}</code></p>
          </div>
          <div>
            <label htmlFor="tpl-2h" className="block text-sm font-medium text-slate-700 mb-1.5">نص تذكير ساعتين</label>
            <textarea id="tpl-2h" rows={2} value={template2h} onChange={(e) => setTemplate2h(e.target.value)} className={`${inputCls} leading-relaxed`} />
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
          <p className="text-sm font-medium text-slate-900">اختبار إرسال تذكير</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="tel" dir="ltr" value={testPhone} onChange={(e) => setTestPhone(e.target.value)}
              placeholder="05xxxxxxxx"
              className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
            />
            <button
              type="button" onClick={runTest} disabled={testBusy}
              className="flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors"
            >
              {testBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              إرسال تجربة
            </button>
          </div>
          {testError && <p className="text-sm text-red-600">{testError}</p>}
          {testResults && (
            <ul className="text-sm space-y-1">
              {testResults.map((r, i) => (
                <li key={i} className="flex items-center justify-between">
                  <span className={r.status === 'sent' ? 'text-emerald-700' : 'text-red-600'}>
                    {r.channel === 'whatsapp' ? 'واتساب' : r.channel === 'sms' ? 'رسالة نصية' : 'بريد'} — {r.status === 'sent' ? 'أُرسلت بنجاح' : `فشل: ${r.error ?? 'خطأ'}`}
                  </span>
                  {r.mock && <span className="text-xs text-slate-400">(وضع المحاكاة)</span>}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-slate-400">بدون رابط مزوّد خارجي، تعمل الرسائل في وضع المحاكاة وتُطبع في السجل.</p>
        </div>

        {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
        {saved && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">تم حفظ الإعدادات.</p>}

        <button type="submit" disabled={busy} className="flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium px-6 py-2.5 rounded-lg transition-colors">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          حفظ الإعدادات
        </button>
      </form>
    </div>
  );
}
