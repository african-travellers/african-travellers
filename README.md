# African Travellers OS

The corporate travel operating system for Africa. B2B SaaS for African companies
managing employee business travel — trip requests, policy-driven approvals,
multi-currency expenses, per diems, and intra-Africa visa guidance in one place.

## Why Africa-specific

- **Intra-Africa visa complexity** — built-in corridor lookup (visa-free / visa-on-arrival / e-visa / embassy visa) shown on every trip automatically.
- **Multi-currency reality** — request in USD, spend in NGN, report in KES. Everything normalizes to the org's base currency.
- **Per diem culture** — automatic per diem entitlements by destination city tier, not card-program assumptions.
- **Approval hierarchies** — a configurable policy engine auto-approves compliant requests and flags violations for approvers.
- **Mobile money** — traveller payout preferences (M-Pesa, MTN MoMo, Airtel Money) captured from day one.

## Quick start

```bash
npm install
npm run db:setup   # creates SQLite db + seeds demo data
npm run dev
```

Then open http://localhost:3000 (if port 3000 is reserved on your machine, run `npx next dev -p 4310`).

### Demo logins (password: `demo1234`)

| Email | Role |
| --- | --- |
| `admin@safarico.demo` | Admin |
| `approver@safarico.demo` | Approver |
| `traveller@safarico.demo` | Traveller |

Or create your own organization via **Sign up**.

## Feature tour

- **Dashboard** — org spend in base currency, monthly trend, top routes, pending approvals, upcoming trips.
- **Trips** — create a request with estimated flight/hotel/ground costs in any currency; the policy engine auto-approves it or routes it to the approval queue with the exact violations listed.
- **Approvals** — queue for approvers with policy flags and one-click approve/reject + comment; full audit trail per trip.
- **Expenses** — per-trip expense log in any currency, converted to base currency; category breakdown; per diem entitlement (nights × tier rate) computed per trip.
- **Visa Guide** — seeded dataset of ~180 African business-travel corridors (12 African countries + US/UK/UAE/China).
- **Team** — roles (Admin / Travel Manager / Approver / Traveller), grades, and mobile-money payout details.
- **Policy** — auto-approve threshold, flight/hotel caps, advance-booking rule, per diem tier rates.
- **Notifications** — in-app feed (sidebar bell with unread badge): trip submitted/approved/rejected and document-expiry warnings.
- **Duty of care** — passport expiry tracking per team member with dashboard warnings (6-month validity rule), plus a live "Travelling now" widget and per-trip emergency contact.
- **Approval chains** — policy-configurable 1- or 2-level approval (approver → admin/finance final sign-off) with a four-eyes rule and full audit history.
- **Cash advances** — request → approve → mark-paid workflow on approved trips, matching per-diem funding culture.
- **Receipts & branding** — receipt attachments (image/PDF) on expenses; upload your organization's logo on the Policy page.
- **Finance exports** — one-click CSV export of trips and expenses (amounts normalized to base currency).
- **Dark/light theme & mobile-first UI** — persisted theme toggle everywhere; responsive shell with a mobile drawer.
- **Public landing page** — marketing page at `/` with sign-up funnel.
- **Booking (demo inventory)** — flight & hotel search on approved trips with one-click booking, behind a provider seam ready for Duffel/Amadeus (`src/lib/services/booking.ts`).
- **Reconciliation** — finance close-out on completed trips: actual spend vs advances paid, reimburse/recover balance, reconciled audit stamp.
- **Email delivery** — outbox drains via SMTP when `SMTP_*` env vars are set (`src/lib/services/mailer.ts`); rows stay queued otherwise.

## Tech stack

- Next.js 15 (App Router) + React 19 + TypeScript
- Tailwind CSS v4
- Prisma ORM + SQLite (dev) — switch `datasource` provider to `postgresql` for production
- JWT session auth (jose + bcryptjs) with middleware route guards
- Server Actions for all web-UI mutations
- REST API under `/api/*` (bearer access/refresh tokens) consumed by the desktop admin client — see below

Static FX rates live in [src/lib/fx.ts](src/lib/fx.ts) behind a single `convert()` — swap in a live provider without touching callers. Visa data is demo-grade: verify with official sources before travel.

## Roadmap (phase 2+)

- Flight/hotel search & booking (Duffel / Amadeus)
- Live FX rates
- M-Pesa (Daraja) / MTN MoMo payout execution for advances & reimbursements
- WhatsApp + email notifications for approvals and trip reminders
- Receipt OCR, travel advisories, carbon reporting
- Postgres + multi-tenant hardening, SSO

## Enterprise & operations features

- **Self-service auth** — email invitations with set-password links, forgot/reset password flows, and TOTP two-factor authentication (`/security`), enforced on both web and API logins.
- **Live FX** — rates refresh from open.er-api.com (cached in-DB, static fallback); each expense stores its base-currency conversion at capture time.
- **Background jobs** — auto-complete overdue trips, passport-expiry alerts, reconciliation reminders, FX refresh and outbox delivery; run in-process every 10 min (`src/instrumentation.ts`) or via external cron `POST /api/jobs/run` (header `x-jobs-secret`).
- **Payout execution** — marking an advance PAID triggers M-Pesa Daraja B2C or MTN MoMo disbursement when `DARAJA_*` / `MOMO_*` env vars are set; otherwise a MANUAL payout record keeps the audit trail.
- **Live flight search** — set `DUFFEL_API_KEY` and approved-trip offers come from Duffel; demo inventory otherwise.
- **Departments & budgets** — cost centers with GL codes and monthly budgets (Policy page); dashboard spend-by-department with budget bars; CSV export includes department/GL columns.
- **Org hierarchy & nationality** — line manager and passport-nationality per member; visa checks follow the traveller's passport, not the trip origin.
- **Audit log** — append-only trail (logins, approvals, payouts, policy/member changes) at `/audit`.
- **Calendar export** — per-trip `.ics` (Add to calendar on the trip page).
- **Tests & CI** — `npm test` (Vitest: policy engine, FX, settlement, TOTP) + GitHub Actions workflow.

## REST API (desktop client)

The sibling `african-travellers-desktop` app consumes a REST API served by this
app at `http://localhost:3000/api`:

- `POST /api/auth/login` → `{ user, accessToken, refreshToken }` (15-min access, 7-day refresh); `POST /api/auth/refresh`, `GET /api/auth/me`, `POST /api/auth/logout`
- `GET|POST /api/trips`, `GET /api/trips/:id`, `POST /api/trips/:id/approve|reject|complete`, `GET|POST /api/trips/:id/expenses`, `GET /api/trips/:id/approvals`
- `GET /api/expenses`, `GET|POST /api/users`, `GET|PATCH|DELETE /api/users/:id`
- `GET /api/organizations`, `GET|PATCH /api/organizations/:id` (+ `/users`, `/policy`, `/settings`, `/trips`, `/stats`)
- `GET|POST /api/visa`, `PATCH|DELETE /api/visa/:id`
- `GET /api/dashboard/stats`, `GET|PATCH /api/notifications`

List endpoints return `{ data, meta }`. Auth is `Authorization: Bearer <accessToken>`.
All queries are scoped to the token's organization; role checks mirror the web UI.
CORS is allowed for the desktop origins (`localhost:1420`, `tauri://localhost`) in
[src/middleware.ts](src/middleware.ts).

See [docs/MVP_BUILD_PROMPT.md](docs/MVP_BUILD_PROMPT.md) for the full product/build spec this MVP was generated from.
