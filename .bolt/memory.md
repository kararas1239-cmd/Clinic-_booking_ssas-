# Project memory

## Product intent & audience

- Multi-tenant clinic & service center booking SaaS MVP (React + TypeScript + Tailwind + Supabase, Vite).
- Tenants (clinics/centers) get a dashboard; customers book via a public per-facility booking page.
- Core flows: 4-step booking (service → provider → time slot → customer details), dashboard for booked/upcoming appointments, automated reminders.
- Entire product is in **Arabic with full RTL layout** — a primary product requirement.
- Business login screen at `/dashboard` supports both a real login form and a one-click demo entry for immediate testing in preview mode.

## Brand personality & voice

- All UI copy, empty/loading states, and customer-facing emails are in Arabic (formal, service-oriented tone).
- Cairo is the chosen Arabic typeface across the app.

## Visual design & UX direction

- RTL layout throughout (`dir="rtl"`), including calendar and stats.
- Landing page explains the service and lists registered facilities with booking links; header button "دخول الأعمال" navigates to the business login screen.
- Dashboard sections: appointments (grouped by day, stats cards: today/upcoming/awaiting confirmation/next 7 days, search + filters, confirm/cancel/complete actions, manual booking modal), monthly calendar (click a day to add appointment), reminders, services, team, settings.
- Settings: facility info, booking hours, appointment length, reminder toggles, copy booking-page URL.
- Demo data: "عيادة النور الطبية" (Riyadh), 4 services, 3 staff, 7 appointments spread across today/upcoming days with mixed statuses.
- Icons from lucide-react; JSX + Tailwind classes; `@/` path alias per `.bolt/prompt`.

## Decisions, constraints & rationale

- Reminders scheduled at 24h and 2h before appointment; reminder log with "run reminders now" trigger; reminder email content prebuilt in Arabic.
- Actual email delivery is stubbed — provider (e.g. Resend/SendGrid) integration later; architecture ready.
- Demo mode: one-click "دخول تجريبي للوحة التحكم" button creates (or reuses) a demo account, seeds full demo data, and navigates straight to the dashboard — designed so preview testing isn't blocked by auth/Supabase availability.
- Routing: app tracks address changes explicitly (fixed bug where clicking "دخول الأعمال" changed the URL but the SPA stayed on the landing page). Navigation uses smooth in-app navigation, including from public booking pages.
- No extra UI/icon packages beyond lucide-react unless necessary (per `.bolt/prompt`).
- Build and quality checks verified passing after the routing fix and Arabic conversion.

## Open questions & assumptions

- Email/SMS provider for real reminder delivery is undecided.
- Missed appointment handling may need an explicit workflow beyond cancel/complete actions.
- Auth/tenant isolation assumed via Supabase (RLS policies not confirmed); demo mode bypasses real auth for testing — real tenant signup vs. demo boundary still to be defined.
- Payment/booking limits for MVP tenancy tiers not discussed.