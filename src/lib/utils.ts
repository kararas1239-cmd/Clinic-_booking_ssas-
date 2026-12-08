import type { Tenant } from './types';

const AR = 'ar-u-nu-latn';

export function formatPrice(cents: number): string {
  return new Intl.NumberFormat(AR, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(cents / 100);
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(AR, { hour: 'numeric', minute: '2-digit' });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(AR, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatDateShort(date: Date): string {
  return date.toLocaleDateString(AR, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Generates the list of bookable start times for a tenant on a given date. */
export function generateSlots(tenant: Tenant, dateStr: string): Date[] {
  const [oh, om] = tenant.open_time.split(':').map(Number);
  const [ch, cm] = tenant.close_time.split(':').map(Number);
  const start = new Date(`${dateStr}T00:00:00`);
  start.setHours(oh, om, 0, 0);
  const end = new Date(`${dateStr}T00:00:00`);
  end.setHours(ch, cm, 0, 0);

  const slots: Date[] = [];
  const cursor = new Date(start);
  while (cursor < end) {
    slots.push(new Date(cursor));
    cursor.setMinutes(cursor.getMinutes() + tenant.slot_minutes);
  }
  return slots;
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
