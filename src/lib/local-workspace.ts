import { supabase } from './supabase';
import type { Appointment, Service, StaffMember, Tenant } from './types';

export type WorkspaceBundle = {
  tenant: Tenant;
  services: Service[];
  staff: StaffMember[];
  appointments: Appointment[];
};

const LS_KEY = 'clinicbook_local_workspaces';
const SLUG_KEY = 'clinicbook_local_slug_map';

/**
 * Builds a clean URL slug from an Arabic or Latin business name.
 * Arabic names have no Latin equivalent, so they get a readable
 * transliteration-free slug based on a random suffix; Latin names are
 * slugified directly.
 */
export function makeSlug(name: string): string {
  const latin = name
    .toLowerCase()
    .replace(/[أإآ]/g, 'a')
    .replace(/[^\u0600-\u06FFa-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/[\u0600-\u06FF]/g, '');
  const base = latin || 'عيادة';
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'clinic'}-${suffix}`.replace(/[^a-zA-Z0-9\u0600-\u06FF-]/g, '');
}

function readStore(): Record<string, WorkspaceBundle> {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) ?? '{}') as Record<string, WorkspaceBundle>;
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, WorkspaceBundle>): void {
  localStorage.setItem(LS_KEY, JSON.stringify(store));
}

function readSlugMap(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SLUG_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function writeSlugMap(map: Record<string, string>): void {
  localStorage.setItem(SLUG_KEY, JSON.stringify(map));
}

/** Registers a slug → id mapping so public page lookups can find local workspaces. */
export function registerLocalSlug(slug: string, tenantId: string): void {
  const map = readSlugMap();
  map[slug] = tenantId;
  writeSlugMap(map);
}

export function getLocalWorkspaceBySlug(slug: string): WorkspaceBundle | null {
  const id = readSlugMap()[slug];
  if (!id) return null;
  return readStore()[id] ?? null;
}

export function getLocalWorkspacesForUser(userId: string): WorkspaceBundle[] {
  return Object.values(readStore()).filter((w) => w.tenant.owner_user_id === userId);
}

function newId(): string {
  return crypto.randomUUID();
}

/** Creates a tenant (+ owner staff row, + starter services) locally when Supabase is unreachable. */
export function createLocalWorkspace(input: {
  userId: string;
  name: string;
  description: string | null;
  phone: string | null;
  address: string | null;
  openTime: string;
  closeTime: string;
}): WorkspaceBundle {
  const now = new Date().toISOString();
  const slug = makeSlug(input.name);
  const tenant: Tenant = {
    id: newId(),
    name: input.name,
    slug,
    description: input.description,
    phone: input.phone,
    address: input.address,
    open_time: input.openTime,
    close_time: input.closeTime,
    slot_minutes: 30,
    reminder_24h_enabled: true,
    reminder_2h_enabled: true,
    owner_user_id: input.userId,
    created_at: now,
  };
  const ownerStaff: StaffMember = {
    id: newId(),
    tenant_id: tenant.id,
    user_id: input.userId,
    name: input.name,
    role: 'owner',
    email: null,
    phone: null,
    specialty: null,
    is_active: true,
    created_at: now,
  };
  const bundle: WorkspaceBundle = {
    tenant,
    services: [],
    staff: [ownerStaff],
    appointments: [],
  };
  const store = readStore();
  store[tenant.id] = bundle;
  writeStore(store);
  registerLocalSlug(slug, tenant.id);
  return bundle;
}

/** Saves an appointment into a local workspace (used when Supabase is unreachable). */
export function addLocalAppointment(tenantId: string, appt: Appointment): void {
  const store = readStore();
  const bundle = store[tenantId];
  if (!bundle) return;
  bundle.appointments.push(appt);
  writeStore(store);
}

export function updateLocalAppointmentStatus(tenantId: string, apptId: string, status: Appointment['status']): void {
  const store = readStore();
  const bundle = store[tenantId];
  if (!bundle) return;
  const appt = bundle.appointments.find((a) => a.id === apptId);
  if (appt) appt.status = status;
  writeStore(store);
}

export function addLocalService(tenantId: string, svc: Service): void {
  const store = readStore();
  const bundle = store[tenantId];
  if (!bundle) return;
  bundle.services.push(svc);
  writeStore(store);
}

export function removeLocalService(tenantId: string, svcId: string): void {
  const store = readStore();
  const bundle = store[tenantId];
  if (!bundle) return;
  bundle.services = bundle.services.filter((s) => s.id !== svcId);
  writeStore(store);
}

export function toggleLocalService(tenantId: string, svcId: string): void {
  const store = readStore();
  const bundle = store[tenantId];
  if (!bundle) return;
  const svc = bundle.services.find((s) => s.id === svcId);
  if (svc) svc.is_active = !svc.is_active;
  writeStore(store);
}

export function addLocalStaff(tenantId: string, member: StaffMember): void {
  const store = readStore();
  const bundle = store[tenantId];
  if (!bundle) return;
  bundle.staff.push(member);
  writeStore(store);
}

export function removeLocalStaff(tenantId: string, memberId: string): void {
  const store = readStore();
  const bundle = store[tenantId];
  if (!bundle) return;
  bundle.staff = bundle.staff.filter((s) => s.id !== memberId);
  writeStore(store);
}

export function toggleLocalStaff(tenantId: string, memberId: string): void {
  const store = readStore();
  const bundle = store[tenantId];
  if (!bundle) return;
  const member = bundle.staff.find((s) => s.id === memberId);
  if (member) member.is_active = !member.is_active;
  writeStore(store);
}

export function updateLocalTenant(tenantId: string, patch: Partial<Tenant>): void {
  const store = readStore();
  const bundle = store[tenantId];
  if (!bundle) return;
  Object.assign(bundle.tenant, patch);
  writeStore(store);
}

/** Attempts a lightweight Supabase reachability check (auth endpoint). */
export async function isSupabaseReachable(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/health`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}
