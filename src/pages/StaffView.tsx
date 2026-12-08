import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { addLocalStaff, getLocalWorkspacesForUser, removeLocalStaff, toggleLocalStaff } from '@/lib/local-workspace';
import { useAuth } from '@/lib/auth';
import type { StaffMember } from '@/lib/types';

interface Props {
  tenantId: string;
}

export default function StaffView({ tenantId }: Props) {
  const { user } = useAuth();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localBundle = getLocalWorkspacesForUser(user?.id ?? '').find((w) => w.tenant.id === tenantId);

  const load = useCallback(async () => {
    setLoading(true);
    if (localBundle) {
      setStaff(localBundle.staff);
      setLoading(false);
      return;
    }
    const { data, error: err } = await supabase
      .from('staff_members')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('created_at');
    if (err) setError(err.message);
    else setStaff(data ?? []);
    setLoading(false);
  }, [tenantId, localBundle]);

  useEffect(() => { load(); }, [load]);

  const addStaff = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (localBundle) {
        addLocalStaff(tenantId, {
          id: crypto.randomUUID(),
          tenant_id: tenantId,
          user_id: null,
          name: name.trim(),
          role: 'staff',
          email: email.trim() || null,
          phone: null,
          specialty: specialty.trim() || null,
          is_active: true,
          created_at: new Date().toISOString(),
        });
        setName(''); setEmail(''); setSpecialty('');
        setAdding(false);
        await load();
        return;
      }
      const { error: err } = await supabase.from('staff_members').insert({
        tenant_id: tenantId,
        name: name.trim(),
        email: email.trim() || null,
        specialty: specialty.trim() || null,
        role: 'staff',
      });
      if (err) throw err;
      setName(''); setEmail(''); setSpecialty('');
      setAdding(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إضافة العضو.');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (s: StaffMember) => {
    setStaff((prev) => prev.map((x) => (x.id === s.id ? { ...x, is_active: !x.is_active } : x)));
    if (localBundle) {
      toggleLocalStaff(tenantId, s.id);
      return;
    }
    const { error: err } = await supabase.from('staff_members').update({ is_active: !s.is_active }).eq('id', s.id);
    if (err) { setError(err.message); load(); }
  };

  const remove = async (s: StaffMember) => {
    if (s.role === 'owner') {
      setError('لا يمكن حذف حساب المالك.');
      return;
    }
    if (localBundle) {
      removeLocalStaff(tenantId, s.id);
      setStaff((prev) => prev.filter((x) => x.id !== s.id));
      return;
    }
    const { error: err } = await supabase.from('staff_members').delete().eq('id', s.id);
    if (err) setError(err.message);
    else setStaff((prev) => prev.filter((x) => x.id !== s.id));
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">الفريق</h2>
          <p className="text-sm text-slate-500 mt-0.5">مقدمو الخدمة الذين يمكن للعملاء الحجز معهم.</p>
        </div>
        <button type="button" onClick={() => setAdding((v) => !v)} className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> إضافة عضو
        </button>
      </div>

      {adding && (
        <form onSubmit={addStaff} className="bg-white border border-slate-200 rounded-xl p-5 mb-6 space-y-4">
          <div>
            <label htmlFor="st-name" className="block text-sm font-medium text-slate-700 mb-1.5">الاسم</label>
            <input id="st-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="د. جميلة الرحبي" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="st-email" className="block text-sm font-medium text-slate-700 mb-1.5">البريد الإلكتروني (اختياري)</label>
              <input id="st-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
            </div>
            <div>
              <label htmlFor="st-spec" className="block text-sm font-medium text-slate-700 mb-1.5">التخصص (اختياري)</label>
              <input id="st-spec" value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="أخصائي علاج طبيعي" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
            </div>
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className="flex-1 flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg transition-colors">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} إضافة العضو
            </button>
            <button type="button" onClick={() => setAdding(false)} className="flex-1 px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 transition-colors">إلغاء</button>
          </div>
        </form>
      )}

      {error && <p className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : staff.length === 0 ? (
        <div className="text-center py-20 text-slate-500 bg-white rounded-2xl border border-slate-200">
          <p className="font-medium text-slate-700">لا يوجد أعضاء بعد</p>
          <p className="text-sm mt-1">أضف مقدمي الخدمة ليختار العملاء من يحجزون معه.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {staff.map((s) => (
            <div key={s.id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleActive(s)}
                  className={`relative w-10 h-6 rounded-full transition-colors ${s.is_active ? 'bg-teal-600' : 'bg-slate-300'}`}
                  aria-label={s.is_active ? 'تعطيل العضو' : 'تفعيل العضو'}
                >
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${s.is_active ? 'translate-x-4' : ''}`} />
                </button>
                {s.role !== 'owner' && (
                  <button type="button" onClick={() => remove(s)} className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" aria-label="حذف العضو">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3 min-w-0">
                <div className="min-w-0 text-left">
                  <p className="font-medium text-slate-900 truncate">
                    {s.name}
                    {s.role === 'owner' && <span className="mr-2 text-[11px] font-medium px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 align-middle">المالك</span>}
                  </p>
                  <p className="text-sm text-slate-500 truncate">{s.specialty ?? s.email ?? 'عضو الفريق'}</p>
                </div>
                <span className="w-10 h-10 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-sm font-semibold shrink-0">
                  {s.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
