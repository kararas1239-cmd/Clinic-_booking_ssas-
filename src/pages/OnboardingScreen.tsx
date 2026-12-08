import { useState, type FormEvent } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useTenant } from '@/lib/tenant-context';
import { useAuth } from '@/lib/auth';
import { createLocalWorkspace, isSupabaseReachable, makeSlug } from '@/lib/local-workspace';

/** Translates raw database/auth errors into clear Arabic messages. */
function arabicError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('row-level security') || msg.includes('42501')) {
    return 'تم رفض العملية لأسباب أمنية. تأكد من تسجيل الدخول ثم حاول مجددًا.';
  }
  if (msg.includes('duplicate key') || msg.includes('23505')) {
    return 'تعذّر توليد رابط فريد. حاول مجددًا.';
  }
  if (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('network')) {
    return 'تعذّر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.';
  }
  return msg || 'تعذّر إنشاء مساحة العمل. حاول مرة أخرى.';
}

export default function OnboardingScreen() {
  const { user } = useAuth();
  const { refresh } = useTenant();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('17:00');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [localMode, setLocalMode] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!user) return;
    if (closeTime <= openTime) {
      setError('يجب أن يكون وقت الإغلاق بعد وقت الافتتاح.');
      return;
    }
    setBusy(true);
    try {
      const slug = makeSlug(name);
      const { data: tenant, error: tErr } = await supabase
        .from('tenants')
        .insert({ name, slug, description: description || null, phone: phone || null, address: address || null, open_time: openTime, close_time: closeTime })
        .select()
        .single();
      if (tErr) throw tErr;

      const { error: sErr } = await supabase.from('staff_members').insert({
        tenant_id: tenant.id,
        user_id: user.id,
        name: name.trim() || 'المالك',
        role: 'owner',
        email: user.email,
      });
      if (sErr) throw sErr;

      await refresh();
    } catch (err) {
      console.error('[onboarding] workspace creation failed:', err);
      const reachable = await isSupabaseReachable();
      if (!reachable) {
        // Supabase unavailable — create the workspace locally so the user
        // isn't blocked from trying the dashboard.
        createLocalWorkspace({
          userId: user.id,
          name: name.trim(),
          description: description.trim() || null,
          phone: phone.trim() || null,
          address: address.trim() || null,
          openTime,
          closeTime,
        });
        setError(null);
        setLocalMode(true);
        setBusy(false);
        return;
      }
      setError(arabicError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 via-white to-emerald-50 px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-teal-600 text-white shadow-lg shadow-teal-600/20 mb-4">
            <Sparkles className="w-7 h-7" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">إعداد مساحة العمل</h1>
          <p className="text-slate-500 mt-1">أخبرنا عن منشأتك — هذه البيانات ستظهر للعملاء في صفحة الحجز.</p>
        </div>

        <form onSubmit={submit} className="bg-white rounded-2xl shadow-xl shadow-slate-900/5 border border-slate-200 p-8 space-y-4">
          <div>
            <label htmlFor="biz-name" className="block text-sm font-medium text-slate-700 mb-1.5">اسم النشاط التجاري</label>
            <input id="biz-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="عيادة النور لطب الأسنان" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
          </div>
          <div>
            <label htmlFor="biz-desc" className="block text-sm font-medium text-slate-700 mb-1.5">الوصف</label>
            <textarea id="biz-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="ما الذي يميز عيادتك؟" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="biz-phone" className="block text-sm font-medium text-slate-700 mb-1.5">الهاتف</label>
              <input id="biz-phone" type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05xxxxxxxx" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
            </div>
            <div>
              <label htmlFor="biz-address" className="block text-sm font-medium text-slate-700 mb-1.5">العنوان</label>
              <input id="biz-address" type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="شارع الملك فهد، الرياض" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="open-time" className="block text-sm font-medium text-slate-700 mb-1.5">وقت الافتتاح</label>
              <input id="open-time" type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
            </div>
            <div>
              <label htmlFor="close-time" className="block text-sm font-medium text-slate-700 mb-1.5">وقت الإغلاق</label>
              <input id="close-time" type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
            </div>
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
          {localMode && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              لم نتمكن من الوصول إلى الخادم، لذلك تم إنشاء مساحة العمل محليًا على هذا الجهاز. ستجد بياناتك جاهزة في لوحة التحكم.
            </p>
          )}

          <button type="submit" disabled={busy} className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg transition-colors">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            إنشاء مساحة العمل
          </button>
        </form>
      </div>
    </div>
  );
}
