/*
# Clinic & Service Center Booking SaaS — core multi-tenant schema

1. Plain-English explanation
   This migration creates the foundation of a multi-tenant booking platform.
   Each business (clinic, dental office, spa, service center) is a "tenant".
   Tenants publish a catalog of services and staff that anyone can browse and
   book through a public booking page. Bookings (appointments) and automated
   reminder logs are stored per tenant. Only the tenant owner (an authenticated
   user who created the tenant) can manage its services, staff, and
   appointments. The public (anonymous visitors) can read the catalog and
   create bookings, but can never read or modify other people's bookings.

2. New Tables
   - `tenants`: a business account. Fields: id, name, slug (unique URL name,
     e.g. "bright-smile-dental"), description, phone, address, open_time,
     close_time, slot_minutes (booking slot length), reminder_24h_enabled,
     reminder_2h_enabled (automated reminder switches), created_at.
   - `services`: bookable services offered by a tenant. Fields: id, tenant_id,
     name, description, duration_minutes, price_cents, is_active, created_at.
   - `staff_members`: people working at the tenant. Fields: id, tenant_id,
     user_id (links the owner's login account when role = 'owner'), name,
     role ('owner' or 'staff'), email, phone, specialty, is_active, created_at.
   - `appointments`: bookings. Fields: id, tenant_id, service_id, staff_id
     (null = "any available staff"), client_name, client_email, client_phone,
     notes, start_time, status ('pending', 'confirmed', 'cancelled',
     'completed'), created_at.
   - `reminder_logs`: one row per automated reminder sent for an appointment,
     so reminders are never sent twice. Fields: id, appointment_id, tenant_id,
     kind ('confirmation', 'reminder_24h', 'reminder_2h'), channel ('email'),
     status ('sent', 'failed', 'skipped'), sent_at.

3. Security changes (Row Level Security)
   - RLS is ENABLED on all five tables.
   - `tenants`, `services`, `staff_members`: readable by everyone (anonymous
     visitors need the catalog for the public booking page). Writes are
     restricted to the tenant owner (authenticated user owning the row).
   - `appointments`: readable only by the owning tenant's owner/staff.
     Anonymous visitors may INSERT bookings (that is the public booking page)
     but can never SELECT, UPDATE or DELETE anything.
   - `reminder_logs`: readable only by the owning tenant; written only by the
     server-side reminder worker (service_role).
   - Explicit GRANTs are added for exactly the roles/verbs used.

4. Helper function
   - `get_booked_slots(tenant_id, date)`: SECURITY DEFINER function returning
     only the booked start times for a tenant on a date. Used by the public
     booking page to hide unavailable slots without exposing any personal
     appointment data to anonymous visitors.

5. Demo data
   - One demo tenant "Bright Smile Dental" (slug: bright-smile-dental) with
     four services and three staff members, so the public booking page has
     content on first load. Inserted idempotently via the unique slug.

6. Important notes
   - No destructive operations; safe to re-run (IF NOT EXISTS / DROP POLICY IF
     EXISTS guards).
   - `staff_members.user_id` defaults to auth.uid() so the owner row is linked
     to the signing-up user automatically.
*/

-- 1. Tenants (business accounts)
CREATE TABLE IF NOT EXISTS tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  description text,
  phone text,
  address text,
  open_time text NOT NULL DEFAULT '09:00',
  close_time text NOT NULL DEFAULT '17:00',
  slot_minutes integer NOT NULL DEFAULT 30 CHECK (slot_minutes BETWEEN 5 AND 240),
  reminder_24h_enabled boolean NOT NULL DEFAULT true,
  reminder_2h_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Services offered by a tenant
CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  duration_minutes integer NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 5 AND 480),
  price_cents integer NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Staff members (including the owner's linked login)
CREATE TABLE IF NOT EXISTS staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL DEFAULT 'staff' CHECK (role IN ('owner', 'staff')),
  email text,
  phone text,
  specialty text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Appointments (bookings)
CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  service_id uuid REFERENCES services(id) ON DELETE SET NULL,
  staff_id uuid REFERENCES staff_members(id) ON DELETE SET NULL,
  client_name text NOT NULL,
  client_email text NOT NULL,
  client_phone text,
  notes text,
  start_time timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Reminder logs (prevents duplicate reminders, powers the reminders view)
CREATE TABLE IF NOT EXISTS reminder_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('confirmation', 'reminder_24h', 'reminder_2h')),
  channel text NOT NULL DEFAULT 'email',
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'failed', 'skipped')),
  sent_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_services_tenant ON services(tenant_id);
CREATE INDEX IF NOT EXISTS idx_staff_tenant ON staff_members(tenant_id);
CREATE INDEX IF NOT EXISTS idx_appointments_tenant_time ON appointments(tenant_id, start_time);
CREATE INDEX IF NOT EXISTS idx_reminder_logs_appt_kind ON reminder_logs(appointment_id, kind);

-- 7. Row Level Security
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminder_logs ENABLE ROW LEVEL SECURITY;

-- tenants: catalog is public; writes are owner-only
DROP POLICY IF EXISTS "Public can view tenants" ON tenants;
CREATE POLICY "Public can view tenants"
ON tenants FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Owner creates own tenant" ON tenants;
CREATE POLICY "Owner creates own tenant"
ON tenants FOR INSERT
TO authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Owner updates own tenant" ON tenants;
CREATE POLICY "Owner updates own tenant"
ON tenants FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = tenants.id AND sm.user_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = tenants.id AND sm.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Owner deletes own tenant" ON tenants;
CREATE POLICY "Owner deletes own tenant"
ON tenants FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = tenants.id AND sm.user_id = auth.uid())
);

-- services: catalog is public; writes owner-only
DROP POLICY IF EXISTS "Public can view services" ON services;
CREATE POLICY "Public can view services"
ON services FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Owner manages services" ON services;
CREATE POLICY "Owner manages services"
ON services FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = services.tenant_id AND sm.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Owner updates services" ON services;
CREATE POLICY "Owner updates services"
ON services FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = services.tenant_id AND sm.user_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = services.tenant_id AND sm.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Owner deletes services" ON services;
CREATE POLICY "Owner deletes services"
ON services FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = services.tenant_id AND sm.user_id = auth.uid())
);

-- staff: list is public (booking page shows staff); writes owner-only
DROP POLICY IF EXISTS "Public can view staff" ON staff_members;
CREATE POLICY "Public can view staff"
ON staff_members FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Owner adds staff" ON staff_members;
CREATE POLICY "Owner adds staff"
ON staff_members FOR INSERT
TO authenticated, anon
WITH CHECK (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = staff_members.tenant_id AND sm.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Owner updates staff" ON staff_members;
CREATE POLICY "Owner updates staff"
ON staff_members FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = staff_members.tenant_id AND sm.user_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = staff_members.tenant_id AND sm.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Owner deletes staff" ON staff_members;
CREATE POLICY "Owner deletes staff"
ON staff_members FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = staff_members.tenant_id AND sm.user_id = auth.uid())
);

-- appointments: only the tenant can read; public can create bookings only
DROP POLICY IF EXISTS "Tenant can view appointments" ON appointments;
CREATE POLICY "Tenant can view appointments"
ON appointments FOR SELECT
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = appointments.tenant_id AND sm.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Public can create bookings" ON appointments;
CREATE POLICY "Public can create bookings"
ON appointments FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM tenants t WHERE t.id = appointments.tenant_id)
  AND appointments.start_time > now() - interval '1 day'
);

DROP POLICY IF EXISTS "Tenant updates appointments" ON appointments;
CREATE POLICY "Tenant updates appointments"
ON appointments FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = appointments.tenant_id AND sm.user_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = appointments.tenant_id AND sm.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Tenant deletes appointments" ON appointments;
CREATE POLICY "Tenant deletes appointments"
ON appointments FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = appointments.tenant_id AND sm.user_id = auth.uid())
);

-- reminder logs: tenant read-only; the reminder worker (service_role) writes
DROP POLICY IF EXISTS "Tenant can view reminder logs" ON reminder_logs;
CREATE POLICY "Tenant can view reminder logs"
ON reminder_logs FOR SELECT
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_members sm WHERE sm.tenant_id = reminder_logs.tenant_id AND sm.user_id = auth.uid())
);

-- 8. Grants (Data API access)
GRANT SELECT ON tenants TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON tenants TO authenticated;

GRANT SELECT ON services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON services TO authenticated;

GRANT SELECT ON staff_members TO anon, authenticated;
GRANT INSERT ON staff_members TO anon, authenticated;
GRANT UPDATE, DELETE ON staff_members TO authenticated;

GRANT SELECT ON appointments TO authenticated;
GRANT INSERT ON appointments TO anon, authenticated;
GRANT UPDATE, DELETE ON appointments TO authenticated;

GRANT SELECT ON reminder_logs TO authenticated;
GRANT SELECT, INSERT ON reminder_logs TO service_role;

-- 9. Helper: booked start times for a tenant on a date (no personal data)
CREATE OR REPLACE FUNCTION get_booked_slots(p_tenant_id uuid, p_date date)
RETURNS timestamptz[]
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT coalesce(array_agg(a.start_time), '{}'::timestamptz[])
  FROM appointments a
  WHERE a.tenant_id = p_tenant_id
    AND a.status IN ('pending', 'confirmed')
    AND (a.start_time AT TIME ZONE 'UTC')::date = p_date;
$$;

REVOKE EXECUTE ON FUNCTION get_booked_slots(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_booked_slots(uuid, date) TO anon, authenticated;

-- 10. Demo tenant with services and staff (idempotent via unique slug)
INSERT INTO tenants (id, name, slug, description, phone, address, open_time, close_time, slot_minutes)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Bright Smile Dental',
  'bright-smile-dental',
  'Friendly, modern dental care for the whole family. Same-week appointments, gentle cleanings, and transparent pricing.',
  '(555) 012-3456',
  '480 Harbor Ave, Suite 210, San Diego, CA',
  '09:00', '17:00', 30
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO services (tenant_id, name, description, duration_minutes, price_cents)
SELECT t.id, v.name, v.description, v.duration, v.price
FROM tenants t,
(VALUES
  ('Teeth Cleaning', 'Full exam and gentle ultrasonic cleaning.', 45, 9000),
  ('Consultation', 'Meet the dentist and build a treatment plan.', 30, 5000),
  ('Teeth Whitening', 'In-office whitening, one session.', 60, 25000),
  ('Filling', 'Tooth-colored composite filling.', 45, 15000)
) AS v(name, description, duration, price)
WHERE t.slug = 'bright-smile-dental'
AND NOT EXISTS (
  SELECT 1 FROM services s WHERE s.tenant_id = t.id AND s.name = v.name
);

INSERT INTO staff_members (tenant_id, name, role, email, specialty)
SELECT t.id, v.name, 'staff', v.email, v.specialty
FROM tenants t,
(VALUES
  ('Dr. Maya Chen', 'maya@brightsmile.example', 'DDS, General Dentistry'),
  ('Dr. Omar Haddad', 'omar@brightsmile.example', 'DMD, Orthodontics'),
  ('Priya Nair', 'priya@brightsmile.example', 'Lead Hygienist')
) AS v(name, email, specialty)
WHERE t.slug = 'bright-smile-dental'
AND NOT EXISTS (
  SELECT 1 FROM staff_members sm WHERE sm.tenant_id = t.id AND sm.name = v.name
);
