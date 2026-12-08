import { useEffect, useState } from 'react';
import { ArrowLeft, BellRing, CalendarCheck, Clock, HeartPulse, Link2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Tenant } from '@/lib/types';

function navigate(path: string) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export default function LandingPage() {
  const [tenants, setTenants] = useState<Tenant[]>([]);

  useEffect(() => {
    supabase
      .from('tenants')
      .select('*')
      .order('created_at')
      .limit(6)
      .then(({ data }) => setTenants(data ?? []));
  }, []);

  const features = [
    { icon: CalendarCheck, title: 'حجز إلكتروني', desc: 'صفحة حجز قابلة للمشاركة مع مواعيد متاحة مباشرة. يحجز العميل في أقل من دقيقة — دون مكالمات متبادلة.' },
    { icon: BellRing, title: 'تذكيرات آلية', desc: 'تأكيد فوري عند الحجز، ثم تذكير قبل 24 ساعة وآخر قبل ساعتين من الموعد تلقائيًا.' },
    { icon: Clock, title: 'أوقاتك، وقواعدك', desc: 'حدد ساعات العمل وطول المواعيد. يعرض التقويم الأوقات المتاحة فعلًا فقط.' },
    { icon: Link2, title: 'جاهز لعدة فروع', desc: 'أدر عدة عيادات أو مراكز خدمة من حساب واحد وبدّل بينها بسهولة.' },
    { icon: ShieldCheck, title: 'خصوصية بالتصميم', desc: 'حجوزات العملاء تظهر لمنشأتك فقط. صفحة الحجز العامة لا تكشف أي بيانات شخصية.' },
  ];

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-10 bg-white/85 backdrop-blur border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <a
            href="/dashboard"
            onClick={(e) => { e.preventDefault(); navigate('/dashboard'); }}
            className="text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 px-4 py-2 rounded-lg transition-colors"
          >
            دخول الأعمال
          </a>
          <div className="flex items-center gap-2.5">
            <span className="font-bold text-slate-900">كلينك بوك</span>
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <HeartPulse className="w-5 h-5" />
            </div>
          </div>
        </div>
      </header>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-20 text-center">
        <p className="inline-flex items-center gap-2 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded-full px-3 py-1 mb-6">
          <BellRing className="w-3.5 h-3.5" /> حجوزات + تذكيرات آلية
        </p>
        <h1 className="text-4xl sm:text-6xl font-bold text-slate-900 tracking-tight leading-[1.15]">
          امتلأ موعدوك،<br />
          <span className="text-teal-600">لا صندوق صوتك.</span>
        </h1>
        <p className="max-w-2xl mx-auto text-lg text-slate-600 mt-6 leading-relaxed">
          يمنحك كلينك بوك صفحة حجز عامة، وتقويمًا للفريق، وتذكيرات تُرسل تلقائيًا —
          ليحضر عملاؤك في مواعيدهم وترتاح إدارتك.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-8">
          <a
            href="/dashboard"
            onClick={(e) => { e.preventDefault(); navigate('/dashboard'); }}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white font-medium px-6 py-3 rounded-lg transition-colors"
          >
            ابدأ باستقبال الحجوزات <ArrowLeft className="w-4 h-4" />
          </a>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="p-6 rounded-2xl border border-slate-200 hover:border-teal-300 hover:shadow-lg hover:shadow-teal-600/5 transition-all">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-4">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-slate-900 mb-1.5">{title}</h3>
              <p className="text-sm text-slate-500 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {tenants.length > 0 && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-24">
          <h2 className="text-2xl font-bold text-slate-900 text-center mb-8">منشآت تحجز عبر كلينك بوك</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {tenants.map((t) => (
              <a
                key={t.id}
                href={`/${t.slug}`}
                onClick={(e) => { e.preventDefault(); navigate(`/${t.slug}`); }}
                className="block p-6 rounded-2xl border border-slate-200 hover:border-teal-300 hover:shadow-lg hover:shadow-teal-600/5 transition-all group"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div>
                    <p className="font-semibold text-slate-900 group-hover:text-teal-700">{t.name}</p>
                    <p className="text-xs text-slate-400">من {t.open_time} حتى {t.close_time}</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-semibold mr-auto">
                    {t.name[0]}
                  </div>
                </div>
                {t.description && <p className="text-sm text-slate-500 line-clamp-2">{t.description}</p>}
                <p className="text-sm text-teal-700 font-medium mt-4 flex items-center gap-1 justify-end">
                  احجز الآن <ArrowLeft className="w-3.5 h-3.5" />
                </p>
              </a>
            ))}
          </div>
        </section>
      )}

      <footer className="border-t border-slate-100 py-8 text-center text-xs text-slate-400">
        كلينك بوك — الحجوزات والتذكيرات للعيادات الحديثة
      </footer>
    </div>
  );
}
