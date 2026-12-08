import { useEffect, useState } from 'react';
import { Clock, HeartPulse, MapPin, Phone } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { BookingView } from '@/lib/types';
import BookingWidget from './BookingWidget';

export function getSlugFromPath(): string | null {
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (parts.length === 0 || parts[0] === 'dashboard') return null;
  return parts[0];
}

export default function PublicBookingPage({ slug }: { slug: string }) {
  const [view, setView] = useState<BookingView | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data: tenant, error: tErr } = await supabase
        .from('tenants')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();
      if (cancelled) return;
      if (tErr || !tenant) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      const [svcRes, staffRes] = await Promise.all([
        supabase.from('services').select('*').eq('tenant_id', tenant.id).order('price_cents'),
        supabase.from('staff_members').select('*').eq('tenant_id', tenant.id).order('created_at'),
      ]);
      if (cancelled) return;
      setView({
        tenant,
        services: svcRes.data ?? [],
        staff: staffRes.data ?? [],
      });
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-pulse text-slate-400">جارٍ تحميل صفحة الحجز…</div>
      </div>
    );
  }

  if (notFound || !view) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <HeartPulse className="w-12 h-12 text-slate-300 mb-4" />
        <h1 className="text-2xl font-bold text-slate-900">الصفحة غير موجودة</h1>
        <p className="text-slate-500 mt-2">لا توجد صفحة حجز بهذا العنوان.</p>
      </div>
    );
  }

  const { tenant, services, staff } = view;

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-emerald-50">
      <header className="border-b border-slate-200/70 bg-white/80 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 leading-tight">{tenant.name}</h1>
              <p className="text-xs text-slate-500">حجز إلكتروني</p>
            </div>
          </div>
          <a
            href="/dashboard"
            onClick={(e) => { e.preventDefault(); window.history.pushState({}, '', '/dashboard'); window.dispatchEvent(new PopStateEvent('popstate')); }}
            className="text-sm font-medium text-teal-700 hover:text-teal-800 transition-colors"
          >
            دخول الأعمال
          </a>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-8">
        <div>
          <BookingWidget tenant={tenant} services={services} staff={staff} />
        </div>
        <aside className="space-y-5">
          {tenant.description && <p className="text-slate-600 leading-relaxed">{tenant.description}</p>}
          <div className="space-y-3 text-sm text-slate-600">
            {tenant.address && (
              <p className="flex items-start gap-2.5"><MapPin className="w-4 h-4 mt-0.5 text-teal-600 shrink-0" />{tenant.address}</p>
            )}
            {tenant.phone && (
              <p className="flex items-center gap-2.5"><Phone className="w-4 h-4 text-teal-600 shrink-0" /><span dir="ltr">{tenant.phone}</span></p>
            )}
            <p className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-teal-600 shrink-0" />
              يوميًا من {tenant.open_time} حتى {tenant.close_time}
            </p>
          </div>
          {staff.filter((s) => s.is_active).length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide mb-3">فريقنا</h2>
              <ul className="space-y-2">
                {staff.filter((s) => s.is_active).map((s) => (
                  <li key={s.id} className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-xs font-semibold">
                      {s.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-slate-800">{s.name}</p>
                      {s.specialty && <p className="text-xs text-slate-500">{s.specialty}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </main>

      <footer className="border-t border-slate-200/70 py-6 text-center text-xs text-slate-400">
        مدعوم من كلينك بوك — الحجوزات والتذكيرات للعيادات الحديثة
      </footer>
    </div>
  );
}
