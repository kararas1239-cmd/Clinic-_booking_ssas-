import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatPrice } from '@/lib/utils';
import { addLocalService, getLocalWorkspacesForUser, removeLocalService, toggleLocalService } from '@/lib/local-workspace';
import { useAuth } from '@/lib/auth';
import type { Service } from '@/lib/types';

interface Props {
  tenantId: string;
}

export default function ServicesView({ tenantId }: Props) {
  const { user } = useAuth();
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState(30);
  const [price, setPrice] = useState('50');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localBundle = getLocalWorkspacesForUser(user?.id ?? '').find((w) => w.tenant.id === tenantId);

  const load = useCallback(async () => {
    setLoading(true);
    if (localBundle) {
      setServices(localBundle.services);
      setLoading(false);
      return;
    }
    const { data, error: err } = await supabase
      .from('services')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('created_at');
    if (err) setError(err.message);
    else setServices(data ?? []);
    setLoading(false);
  }, [tenantId, localBundle]);

  useEffect(() => { load(); }, [load]);

  const addService = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const priceCents = Math.round(parseFloat(price || '0') * 100);
      if (localBundle) {
        addLocalService(tenantId, {
          id: crypto.randomUUID(),
          tenant_id: tenantId,
          name: name.trim(),
          description: description.trim() || null,
          duration_minutes: duration,
          price_cents: Number.isFinite(priceCents) ? Math.max(0, priceCents) : 0,
          is_active: true,
          created_at: new Date().toISOString(),
        });
        setName(''); setDescription(''); setDuration(30); setPrice('50');
        setAdding(false);
        await load();
        return;
      }
      const { error: err } = await supabase.from('services').insert({
        tenant_id: tenantId,
        name: name.trim(),
        description: description.trim() || null,
        duration_minutes: duration,
        price_cents: Number.isFinite(priceCents) ? Math.max(0, priceCents) : 0,
      });
      if (err) throw err;
      setName(''); setDescription(''); setDuration(30); setPrice('50');
      setAdding(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إضافة الخدمة.');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (s: Service) => {
    setServices((prev) => prev.map((x) => (x.id === s.id ? { ...x, is_active: !x.is_active } : x)));
    if (localBundle) {
      toggleLocalService(tenantId, s.id);
      return;
    }
    const { error: err } = await supabase.from('services').update({ is_active: !s.is_active }).eq('id', s.id);
    if (err) { setError(err.message); load(); }
  };

  const remove = async (s: Service) => {
    if (localBundle) {
      removeLocalService(tenantId, s.id);
      setServices((prev) => prev.filter((x) => x.id !== s.id));
      return;
    }
    const { error: err } = await supabase.from('services').delete().eq('id', s.id);
    if (err) setError(err.message);
    else setServices((prev) => prev.filter((x) => x.id !== s.id));
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">الخدمات</h2>
          <p className="text-sm text-slate-500 mt-0.5">ما يمكن للعملاء حجزه من صفحتك العامة.</p>
        </div>
        <button type="button" onClick={() => setAdding((v) => !v)} className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> إضافة خدمة
        </button>
      </div>

      {adding && (
        <form onSubmit={addService} className="bg-white border border-slate-200 rounded-xl p-5 mb-6 space-y-4">
          <div>
            <label htmlFor="svc-name" className="block text-sm font-medium text-slate-700 mb-1.5">الاسم</label>
            <input id="svc-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="تنظيف عميق للأسنان" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
          </div>
          <div>
            <label htmlFor="svc-desc" className="block text-sm font-medium text-slate-700 mb-1.5">الوصف</label>
            <textarea id="svc-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="svc-duration" className="block text-sm font-medium text-slate-700 mb-1.5">المدة (بالدقائق)</label>
              <input id="svc-duration" type="number" min={5} max={480} step={5} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
            </div>
            <div>
              <label htmlFor="svc-price" className="block text-sm font-medium text-slate-700 mb-1.5">السعر (دولار)</label>
              <input id="svc-price" type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500" />
            </div>
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className="flex-1 flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg transition-colors">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} إضافة الخدمة
            </button>
            <button type="button" onClick={() => setAdding(false)} className="flex-1 px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 transition-colors">إلغاء</button>
          </div>
        </form>
      )}

      {error && <p className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : services.length === 0 ? (
        <div className="text-center py-20 text-slate-500 bg-white rounded-2xl border border-slate-200">
          <p className="font-medium text-slate-700">لا توجد خدمات بعد</p>
          <p className="text-sm mt-1">أضف أول خدمة لتبدأ استقبال الحجوزات.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {services.map((s) => (
            <div key={s.id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleActive(s)}
                  className={`relative w-10 h-6 rounded-full transition-colors ${s.is_active ? 'bg-teal-600' : 'bg-slate-300'}`}
                  aria-label={s.is_active ? 'تعطيل الخدمة' : 'تفعيل الخدمة'}
                >
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${s.is_active ? 'translate-x-4' : ''}`} />
                </button>
                <button type="button" onClick={() => remove(s)} className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" aria-label="حذف الخدمة">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="min-w-0 text-left">
                <p className="font-medium text-slate-900">{s.name}</p>
                {s.description && <p className="text-sm text-slate-500 truncate">{s.description}</p>}
                <p className="text-xs text-slate-400 mt-0.5">{s.duration_minutes} دقيقة · {formatPrice(s.price_cents)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
