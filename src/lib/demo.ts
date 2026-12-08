import { supabase } from './supabase';
import type { Appointment } from './types';

const DEMO_EMAIL = 'demo@clinicbook.app';
const DEMO_PASSWORD = 'demo123456';

function atHour(dayOffset: number, hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** Creates tenant + services + staff + sample appointments for the demo user. */
async function seedDemoData(): Promise<void> {
  const { data: existingTenant } = await supabase
    .from('tenants')
    .select('id')
    .eq('slug', 'demo-clinic')
    .maybeSingle();
  if (existingTenant) return;

  const { data: tenant, error: tErr } = await supabase
    .from('tenants')
    .insert({
      name: 'عيادة النور الطبية',
      slug: 'demo-clinic',
      description: 'عيادة متعددة التخصصات تقدم رعاية شاملة لكل أفراد الأسرة، بحجوزات مرنة وتذكيرات آلية.',
      phone: '0555123456',
      address: 'شارع العليا، الرياض',
      open_time: '09:00',
      close_time: '17:00',
      slot_minutes: 30,
      reminder_24h_enabled: true,
      reminder_2h_enabled: true,
    })
    .select()
    .single();
  if (tErr) throw tErr;

  const { data: staffRows, error: sErr } = await supabase
    .from('staff_members')
    .insert([
      { tenant_id: tenant.id, name: 'د. أحمد النور', role: 'owner', email: DEMO_EMAIL, specialty: 'طب عام' },
      { tenant_id: tenant.id, name: 'د. ليلى حسن', role: 'staff', specialty: 'طب أسنان' },
      { tenant_id: tenant.id, name: 'سامي عبدالله', role: 'staff', specialty: 'علاج طبيعي' },
    ])
    .select();
  if (sErr) throw sErr;

  const { data: svcRows, error: vErr } = await supabase
    .from('services')
    .insert([
      { tenant_id: tenant.id, name: 'استشارة عامة', description: 'كشف وفحص أولي مع خطة علاج.', duration_minutes: 30, price_cents: 10000 },
      { tenant_id: tenant.id, name: 'تنظيف الأسنان', description: 'تنظيف وتلميع احترافي للأسنان.', duration_minutes: 45, price_cents: 15000 },
      { tenant_id: tenant.id, name: 'جلسة علاج طبيعي', description: 'جلسة تأهيلية مع أخصائي.', duration_minutes: 60, price_cents: 20000 },
      { tenant_id: tenant.id, name: 'تبييض الأسنان', description: 'جلسة تبييض داخل العيادة.', duration_minutes: 60, price_cents: 45000 },
    ])
    .select();
  if (vErr) throw vErr;

  const clients = [
    { name: 'منى العتيبي', email: 'mona@example.com', phone: '0551110001' },
    { name: 'خالد إبراهيم', email: 'khaled@example.com', phone: '0551110002' },
    { name: 'ريم السالم', email: 'reem@example.com', phone: '0551110003' },
    { name: 'يوسف الحربي', email: 'yousef@example.com', phone: '0551110004' },
    { name: 'سارة القحطاني', email: 'sara@example.com', phone: '0551110005' },
  ];

  const samples: Array<{
    dayOffset: number; hour: number; minute?: number; serviceIdx: number; staffIdx: number;
    status: Appointment['status']; clientIdx: number;
  }> = [
    { dayOffset: 0, hour: 10, serviceIdx: 0, staffIdx: 0, status: 'confirmed', clientIdx: 0 },
    { dayOffset: 0, hour: 11, minute: 30, serviceIdx: 1, staffIdx: 1, status: 'pending', clientIdx: 1 },
    { dayOffset: 0, hour: 15, serviceIdx: 2, staffIdx: 2, status: 'confirmed', clientIdx: 2 },
    { dayOffset: 1, hour: 9, minute: 30, serviceIdx: 1, staffIdx: 1, status: 'confirmed', clientIdx: 3 },
    { dayOffset: 1, hour: 13, serviceIdx: 0, staffIdx: 0, status: 'pending', clientIdx: 4 },
    { dayOffset: 3, hour: 12, serviceIdx: 3, staffIdx: 1, status: 'confirmed', clientIdx: 1 },
    { dayOffset: 7, hour: 16, serviceIdx: 2, staffIdx: 2, status: 'confirmed', clientIdx: 0 },
  ];

  const rows = samples.map((s, i) => ({
    tenant_id: tenant.id,
    service_id: svcRows[s.serviceIdx].id,
    staff_id: staffRows[s.staffIdx].id,
    client_name: clients[s.clientIdx].name,
    client_email: clients[s.clientIdx].email,
    client_phone: clients[s.clientIdx].phone,
    start_time: atHour(s.dayOffset, s.hour, s.minute ?? 0).toISOString(),
    status: s.status,
  }));

  const { error: aErr } = await supabase.from('appointments').insert(rows);
  if (aErr) throw aErr;
}

/** One-click demo sign-in: signs in (creating + seeding the account if needed). */
export async function demoSignIn(): Promise<void> {
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: DEMO_EMAIL,
    password: DEMO_PASSWORD,
  });

  if (!signInErr) {
    // Account may exist without seeded data (e.g. an interrupted run).
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: membership } = await supabase
        .from('staff_members')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
      if (!membership) await seedDemoData();
    }
    return;
  }

  const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
    email: DEMO_EMAIL,
    password: DEMO_PASSWORD,
  });
  if (signUpErr) throw signUpErr;
  if (!signUpData.session) {
    throw new Error('تعذّر تسجيل الدخول التجريبي تلقائيًا. استخدم النموذج للتسجيل اليدوي.');
  }
  await seedDemoData();
}
