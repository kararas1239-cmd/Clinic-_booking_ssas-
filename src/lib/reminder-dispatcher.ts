import { supabase } from './supabase';
import type { DefaultReminderChannel, ReminderChannel, Tenant } from './types';

/**
 * Renders an Arabic reminder template by substituting supported variables:
 * {{customer_name}}, {{clinic_name}}, {{service_name}}, {{date}}, {{time}}.
 */
export function renderTemplate(
  template: string,
  vars: { customer_name: string; clinic_name: string; service_name: string; date: string; time: string },
): string {
  return template
    .replaceAll('{{customer_name}}', vars.customer_name)
    .replaceAll('{{clinic_name}}', vars.clinic_name)
    .replaceAll('{{service_name}}', vars.service_name)
    .replaceAll('{{date}}', vars.date)
    .replaceAll('{{time}}', vars.time);
}

/** Channels to use for a tenant's default preference. */
export function channelsFor(preference: DefaultReminderChannel): ReminderChannel[] {
  if (preference === 'both') return ['whatsapp', 'sms'];
  return [preference];
}

export const DEFAULT_TEMPLATE_24H =
  'مرحبًا {{customer_name}}، نذكّرك بموعدك في {{clinic_name}} — {{service_name}} — يوم {{date}} الساعة {{time}}. نراك قريبًا!';

export const DEFAULT_TEMPLATE_2H =
  'مرحبًا {{customer_name}}، موعدك في {{clinic_name}} — {{service_name}} — بعد قليل، الساعة {{time}}. بانتظارك!';

export interface DispatchResult {
  id: string;
  channel: ReminderChannel;
  recipient: string;
  status: 'sent' | 'failed';
  error?: string;
  mock?: boolean;
}

/**
 * Sends one reminder message. If VITE_REMINDER_WEBHOOK_URL is configured,
 * POSTs {channel, recipient, message} to it; otherwise runs in mock mode
 * (logs to console and reports success so the flow stays testable).
 */
export async function sendReminderMessage(
  channel: ReminderChannel,
  recipient: string,
  message: string,
): Promise<DispatchResult> {
  const webhookUrl = import.meta.env.VITE_REMINDER_WEBHOOK_URL as string | undefined;

  if (!webhookUrl) {
    console.log(`[reminder:mock] ${channel} → ${recipient}\n${message}`);
    return { id: '', channel, recipient, status: 'sent', mock: true };
  }

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, recipient, message }),
    });
    if (!res.ok) {
      return { id: '', channel, recipient, status: 'failed', error: `Webhook responded ${res.status}` };
    }
    return { id: '', channel, recipient, status: 'sent' };
  } catch (err) {
    return {
      id: '',
      channel,
      recipient,
      status: 'failed',
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

/**
 * Test-send: renders a sample reminder for a tenant and sends it to the given
 * phone number on each of the tenant's chosen channels. Returns per-channel
 * results. Does not touch the database.
 */
export async function sendTestReminder(
  tenant: Tenant,
  phone: string,
  sampleName = 'أحمد تجريبي',
  sampleService = 'استشارة عامة',
): Promise<DispatchResult[]> {
  const now = new Date();
  const vars = {
    customer_name: sampleName,
    clinic_name: tenant.name,
    service_name: sampleService,
    date: now.toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long' }),
    time: now.toLocaleTimeString('ar', { hour: 'numeric', minute: '2-digit' }),
  };
  const template = tenant.reminder_template_24h || DEFAULT_TEMPLATE_24H;
  const message = renderTemplate(template, vars);
  const channelPref = tenant.default_reminder_channel ?? 'whatsapp';
  const channels = channelsFor(channelPref);

  return Promise.all(channels.map((ch) => sendReminderMessage(ch, phone, message)));
}

/**
 * Server dispatcher: calls the Supabase edge function which reads queued
 * reminders whose scheduled_for <= now, sends them, and updates statuses.
 */
export async function runReminderDispatcher(): Promise<{ ok: boolean; processed?: number; error?: string }> {
  try {
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-reminders`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: body?.error ?? `فشل الطلب (${res.status})` };
    return { ok: true, processed: body.processed ?? 0 };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'تعذّر الاتصال' };
  }
}

/** Queues reminder rows (per channel) for an upcoming appointment. */
export async function queueRemindersForAppointment(params: {
  tenant: Tenant;
  appointmentId: string;
  clientName: string;
  clientPhone: string | null;
  clientEmail: string | null;
  serviceName: string | null;
  startTimeIso: string;
}): Promise<number> {
  const { tenant, appointmentId, clientName, clientPhone, clientEmail, serviceName, startTimeIso } = params;
  const start = new Date(startTimeIso);
  const vars = {
    customer_name: clientName,
    clinic_name: tenant.name,
    service_name: serviceName ?? 'موعد',
    date: start.toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long' }),
    time: start.toLocaleTimeString('ar', { hour: 'numeric', minute: '2-digit' }),
  };

  const jobs: Array<{ channel: ReminderChannel; recipient: string; scheduledFor: Date; template: string; kind: 'reminder_24h' | 'reminder_2h' }> = [];
  const channels = channelsFor(tenant.default_reminder_channel ?? 'whatsapp');

  const recipientFor = (ch: ReminderChannel): string | null => {
    if (ch === 'email') return clientEmail;
    return clientPhone;
  };

  if (tenant.reminder_24h_enabled) {
    const when = new Date(start.getTime() - 24 * 3600 * 1000);
    if (when.getTime() > Date.now()) {
      for (const ch of channels) {
        const r = recipientFor(ch);
        if (r) jobs.push({ channel: ch, recipient: r, scheduledFor: when, template: tenant.reminder_template_24h || DEFAULT_TEMPLATE_24H, kind: 'reminder_24h' });
      }
    }
  }
  if (tenant.reminder_2h_enabled) {
    const when = new Date(start.getTime() - 2 * 3600 * 1000);
    if (when.getTime() > Date.now()) {
      for (const ch of channels) {
        const r = recipientFor(ch);
        if (r) jobs.push({ channel: ch, recipient: r, scheduledFor: when, template: tenant.reminder_template_2h || DEFAULT_TEMPLATE_2H, kind: 'reminder_2h' });
      }
    }
  }

  if (jobs.length === 0) return 0;

  const rows = jobs.map((j) => ({
    tenant_id: tenant.id,
    appointment_id: appointmentId,
    channel: j.channel,
    recipient: j.recipient,
    message: renderTemplate(j.template, vars),
    status: 'queued' as const,
    scheduled_for: j.scheduledFor.toISOString(),
  }));

  const localBundle = false; // local workspaces bypass this path (handled by caller)
  if (localBundle) return rows.length;

  const { error } = await supabase.from('reminders').insert(rows);
  if (error) {
    console.error('[reminders] queue failed:', error);
    return 0;
  }
  return rows.length;
}
