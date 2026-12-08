import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

interface QueuedReminder {
  id: string;
  tenant_id: string;
  appointment_id: string | null;
  channel: 'whatsapp' | 'sms' | 'email';
  recipient: string;
  message: string;
  scheduled_for: string;
}

const WEBHOOK_URL = Deno.env.get('REMINDER_WEBHOOK_URL') ?? '';

// Sends via the configured webhook when set; otherwise mock-mode logs the
// message and reports success so the dispatch flow stays testable end-to-end.
async function deliver(r: QueuedReminder): Promise<{ ok: boolean; error?: string; mock: boolean }> {
  if (!WEBHOOK_URL) {
    console.log(`[send-reminders:mock] ${r.channel} → ${r.recipient}\n${r.message}`);
    return { ok: true, mock: true };
  }
  try {
    const res = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: r.channel, recipient: r.recipient, message: r.message }),
    });
    if (!res.ok) return { ok: false, error: `Webhook responded ${res.status}`, mock: false };
    return { ok: true, mock: false };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Network error', mock: false };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace('Bearer ', '').trim();
    if (!token) {
      return new Response(JSON.stringify({ error: 'Missing authorization' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: userData } = await supabase.auth.getUser(token);
    if (!userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const now = new Date().toISOString();

    // Read due queued reminders (service_role bypasses RLS; rows are tenant-scoped in the table).
    const { data: due, error: qErr } = await admin
      .from('reminders')
      .select('id, tenant_id, appointment_id, channel, recipient, message, scheduled_for')
      .eq('status', 'queued')
      .lte('scheduled_for', now)
      .order('scheduled_for', { ascending: true })
      .limit(200);

    if (qErr) throw qErr;

    const results: Array<{ id: string; channel: string; status: string }> = [];
    let mockCount = 0;

    for (const raw of due ?? []) {
      const r = raw as QueuedReminder;
      const outcome = await deliver(r);

      const { error: updErr } = await admin
        .from('reminders')
        .update({
          status: outcome.ok ? 'sent' : 'failed',
          sent_at: outcome.ok ? new Date().toISOString() : null,
          error: outcome.ok ? null : outcome.error ?? 'Send failed',
        })
        .eq('id', r.id);

      if (updErr) console.error('[send-reminders] update failed for', r.id, updErr);

      // Mirror to reminder_logs for the tenant-facing history view.
      await admin.from('reminder_logs').insert({
        appointment_id: r.appointment_id,
        tenant_id: r.tenant_id,
        kind: 'reminder_2h',
        channel: r.channel,
        status: outcome.ok ? 'sent' : 'failed',
        scheduled_for: r.scheduled_for,
      });

      if (outcome.mock) mockCount += 1;
      results.push({ id: r.id, channel: r.channel, status: outcome.ok ? 'sent' : 'failed' });
    }

    return new Response(JSON.stringify({
      ok: true,
      processed: results.length,
      mock: mockCount,
      webhook_configured: Boolean(WEBHOOK_URL),
      details: results,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
