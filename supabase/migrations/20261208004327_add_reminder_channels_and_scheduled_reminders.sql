/*
# Reminder channels: WhatsApp/SMS support, templates, and scheduled dispatch

1. Plain-English explanation
   This migration upgrades the reminder system from email-only to support
   WhatsApp and SMS channels. Each clinic can now choose its default reminder
   channel (whatsapp, sms, both, or email), customize the Arabic message
   template with placeholders like {{customer_name}}, and test-send to a phone
   number. Reminders are now stored as scheduled messages in a new table
   (`reminders`) with a `scheduled_for` timestamp and `queued` status, which a
   dispatcher (edge function) picks up and sends when due.

2. Modified tables
   - `tenants`: new columns
     - `default_reminder_channel` text, default 'whatsapp', one of
       'whatsapp' | 'sms' | 'both' | 'email'.
     - `reminder_template_24h` text — Arabic template for the 24h reminder.
     - `reminder_template_2h` text — Arabic template for the 2h reminder.
     - `test_phone` text — phone number used for test sends.
   - `reminder_logs`: new columns
     - `channel` widened semantics: 'whatsapp' | 'sms' | 'email' (already
       existed as text; now documented).
     - `scheduled_for` timestamptz (nullable) — when the message is due.

3. New Tables
   - `reminders`: one row per scheduled outgoing message.
     - `id` uuid PK
     - `tenant_id` uuid → tenants (cascade)
     - `appointment_id` uuid → appointments (cascade, nullable)
     - `channel` text NOT NULL ('whatsapp' | 'sms' | 'email')
     - `recipient` text NOT NULL (phone number or email)
     - `message` text NOT NULL (rendered Arabic body)
     - `status` text NOT NULL default 'queued' ('queued' | 'sent' | 'failed')
     - `scheduled_for` timestamptz NOT NULL
     - `sent_at` timestamptz nullable
     - `error` text nullable
     - `created_at` timestamptz default now()

4. Security changes
   - RLS ENABLED on `reminders`.
   - Tenant members (authenticated, linked via staff_members) can SELECT their
     own tenant's rows and INSERT new scheduled reminders.
   - service_role retains full access for the dispatcher (via grants).
   - Explicit GRANTs for anon/authenticated/service_role on the new columns
     and table.

5. Backfill
   - Existing reminder_logs rows get channel='email' preserved; new columns
     are nullable so no data rewrite is needed.
   - Existing tenants get Arabic default templates.

6. Important notes
   - Idempotent: ADD COLUMN IF NOT EXISTS, guarded CREATE TABLE, drop-first
     policy creation.
   - No destructive changes.
*/

-- 1. tenants: channel preference, templates, test phone
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS default_reminder_channel text NOT NULL DEFAULT 'whatsapp'
  CHECK (default_reminder_channel IN ('whatsapp', 'sms', 'both', 'email'));
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS reminder_template_24h text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS reminder_template_2h text;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS test_phone text;

-- Backfill sensible Arabic defaults
UPDATE tenants
SET reminder_template_24h = coalesce(
  reminder_template_24h,
  'مرحبًا {{customer_name}}، نذكّرك بموعدك في {{clinic_name}} — {{service_name}} — يوم {{date}} الساعة {{time}}. نراك قريبًا!'
),
reminder_template_2h = coalesce(
  reminder_template_2h,
  'مرحبًا {{customer_name}}، موعدك في {{clinic_name}} — {{service_name}} — بعد قليل، الساعة {{time}}. بانتظارك!'
)
WHERE reminder_template_24h IS NULL OR reminder_template_2h IS NULL;

-- 2. reminder_logs: scheduled_for
ALTER TABLE reminder_logs ADD COLUMN IF NOT EXISTS scheduled_for timestamptz;

-- 3. New scheduled reminders table
CREATE TABLE IF NOT EXISTS reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES appointments(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'email')),
  recipient text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed')),
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_reminders_tenant ON reminders(tenant_id, scheduled_for DESC);

ALTER TABLE reminders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant can view reminders" ON reminders;
CREATE POLICY "Tenant can view reminders"
ON reminders FOR SELECT
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = reminders.tenant_id AND sm.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Tenant can create reminders" ON reminders;
CREATE POLICY "Tenant can create reminders"
ON reminders FOR INSERT
TO authenticated, anon
WITH CHECK (
  EXISTS (SELECT 1 FROM tenants t WHERE t.id = reminders.tenant_id)
);

DROP POLICY IF EXISTS "Tenant can update reminders" ON reminders;
CREATE POLICY "Tenant can update reminders"
ON reminders FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = reminders.tenant_id AND sm.user_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = reminders.tenant_id AND sm.user_id = auth.uid())
);

-- 4. Grants
GRANT SELECT, INSERT, UPDATE ON reminders TO authenticated;
GRANT SELECT, INSERT ON reminders TO anon;
GRANT ALL ON reminders TO service_role;
GRANT SELECT ON reminders TO anon;

-- 5. reminder_logs: ensure service_role can write (dispatcher)
GRANT INSERT ON reminder_logs TO service_role;
GRANT SELECT ON reminder_logs TO anon;
