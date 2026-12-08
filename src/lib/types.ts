export type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';

export type ReminderChannel = 'whatsapp' | 'sms' | 'email';
export type DefaultReminderChannel = 'whatsapp' | 'sms' | 'both' | 'email';
export type ReminderStatus = 'queued' | 'sent' | 'failed';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  phone: string | null;
  address: string | null;
  open_time: string;
  close_time: string;
  slot_minutes: number;
  reminder_24h_enabled: boolean;
  reminder_2h_enabled: boolean;
  default_reminder_channel?: DefaultReminderChannel;
  reminder_template_24h?: string | null;
  reminder_template_2h?: string | null;
  test_phone?: string | null;
  owner_user_id?: string | null;
  created_at: string;
}

export interface Service {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price_cents: number;
  is_active: boolean;
  created_at: string;
}

export interface StaffMember {
  id: string;
  tenant_id: string;
  user_id: string | null;
  name: string;
  role: 'owner' | 'staff';
  email: string | null;
  phone: string | null;
  specialty: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Appointment {
  id: string;
  tenant_id: string;
  service_id: string | null;
  staff_id: string | null;
  client_name: string;
  client_email: string;
  client_phone: string | null;
  notes: string | null;
  start_time: string;
  status: AppointmentStatus;
  created_at: string;
  service?: Service | null;
  staff?: StaffMember | null;
}

export interface ReminderLog {
  id: string;
  appointment_id: string;
  tenant_id: string;
  kind: 'confirmation' | 'reminder_24h' | 'reminder_2h';
  channel: string;
  status: 'sent' | 'failed' | 'skipped';
  sent_at: string;
  scheduled_for?: string | null;
}

export interface ScheduledReminder {
  id: string;
  tenant_id: string;
  appointment_id: string | null;
  channel: ReminderChannel;
  recipient: string;
  message: string;
  status: ReminderStatus;
  scheduled_for: string;
  sent_at: string | null;
  error: string | null;
  created_at: string;
}

export type BookingView = {
  tenant: Tenant;
  services: Service[];
  staff: StaffMember[];
};

export type DashboardStats = {
  todayCount: number;
  upcomingCount: number;
  pendingCount: number;
  weekCount: number;
};
