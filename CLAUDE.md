# African Travellers OS - CLAUDE.md

## Project Overview

African Travellers OS is a B2B SaaS platform for African companies managing corporate travel. It handles trip requests, policy-driven approvals, multi-currency expenses, per diems, and intra-Africa visa guidance.

**Target:** African SMEs, mid-market corporates, NGOs, consultancies

**Key Differentiators:**
- Intra-Africa visa complexity (corridor-based lookup)
- Multi-currency reality (budget USD, spend NGN, report KES)
- Per diem culture (daily allowances by city tier)
- Policy-driven approval hierarchies
- Mobile money payout preferences (M-Pesa, MTN MoMo, Airtel Money)

## Tech Stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS v4**
- **Prisma ORM** + SQLite (dev) → PostgreSQL (prod)
- **Auth:** JWT cookies (jose + bcryptjs) + Next.js middleware
- **Mutations (web UI):** Server Actions
- **Data Fetching:** Server Components
- **REST API:** `src/app/api/**` route handlers (bearer tokens) for the desktop client; shared business logic lives in `src/lib/services/`

## Quick Start

```bash
npm install
npm run db:setup    # Creates SQLite DB + seeds demo data
npm run dev         # http://localhost:3000
npm run build       # Type-check + build (must pass)
```

## Demo Accounts (password: `demo1234`)

| Email | Role |
|-------|------|
| admin@safarico.demo | Admin |
| approver@safarico.demo | Approver |
| traveller@safarico.demo | Traveller |

## Project Structure

```
src/
├── app/
│   ├── (auth)/          # Login, Signup
│   ├── (app)/           # Protected routes
│   │   ├── dashboard/   # Org spend analytics
│   │   ├── trips/       # Trip CRUD + details
│   │   ├── approvals/   # Approver queue
│   │   ├── expenses/    # Per-trip expense log
│   │   ├── policy/      # Travel policy config
│   │   ├── team/        # Team management
│   │   ├── visa-guide/  # Visa corridor lookup
│   │   └── layout.tsx   # App shell + sidebar
│   ├── layout.tsx
│   ├── page.tsx         # Landing (redirects)
│   └── globals.css
├── components/
│   ├── ui.tsx           # Button, Card, Badge, Input, Select, Table, Modal, Sidebar, etc.
│   └── SubmitButton.tsx
├── lib/
│   ├── db.ts            # Prisma singleton
│   ├── session.ts       # JWT session (getSession, createSession, destroySession)
│   ├── policy.ts        # Policy evaluation engine
│   ├── fx.ts            # Static FX conversion (convert())
│   ├── format.ts        # Currency/date formatting
│   ├── countries.ts     # Country/currency helpers
│   └── actions/
│       ├── auth.ts
│       ├── trips.ts
│       ├── expenses.ts
│       ├── policy.ts
│       └── team.ts
├── middleware.ts        # Auth guards for (app)/ routes
└── prisma/
    ├── schema.prisma
    └── seed.ts
```

## Database Models (Prisma)

- **Organization** — name, baseCurrency, hqCountry
- **User** — email, passwordHash, role (ADMIN/TRAVEL_MANAGER/APPROVER/TRAVELLER), grade, mobileMoneyProvider, mobileMoneyNumber
- **TravelPolicy** — autoApproveThreshold, maxFlightCost, maxHotelPerNight, advanceBookingDays, perDiemTier1/2/3
- **PerDiemRate** — tier, dailyRate (linked to policy)
- **Trip** — purpose, origin/destination, dates, estimated costs (flight/hotel/ground), currency, status, policyFlags
- **TripApproval** — tripId, approverId, action (APPROVE/REJECT), comment, createdAt
- **Expense** — tripId, category, amount, currency, note, convertedAmount (base currency)
- **VisaRequirement** — passportCountry, destinationCountry, requirement (VISA_FREE/VOA/E_VISA/EMBASSY_VISA), notes

## Key Patterns

### Server Actions (all mutations)
```typescript
// src/lib/actions/trips.ts
export async function createTrip(input: TripInput) {
  const session = await getSession()
  // validate, evaluate policy, create trip + approvals
}
```

### Policy Engine (`src/lib/policy.ts`)
```typescript
evaluateTripRequest(trip, policy): { approved: boolean; flags: string[] }
```
- Auto-approves if under threshold AND within category caps
- Returns specific violation flags for approver queue

### FX Conversion (`src/lib/fx.ts`)
```typescript
convert(amount: number, from: string, to: string): number
```
Static rates — swap provider without touching callers.

### Auth
- `getSession()` → User + Org from JWT cookie
- `middleware.ts` protects `(app)/` routes

### UI Components (`src/components/ui.tsx`)
Reusable: Button, Card, Badge, Input, Select, Table, Modal, Sidebar, StatusBadge, CurrencyInput

## Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start dev server |
| `npm run build` | Type-check + build (CI gate) |
| `npm run db:setup` | prisma migrate + seed |
| `npx prisma studio` | DB GUI |

## Agent Guidelines

### When making changes:
1. **Run `npm run build` after edits** — must pass
2. **Use Server Actions** for web-UI mutations; the REST API under `src/app/api/` exists for the desktop client — put shared business logic in `src/lib/services/` so both call the same code
3. **Use Server Components** for data fetching
4. **Maintain type safety** Prisma → Actions → Components
5. **Use existing UI components** from `ui.tsx`
6. **FX conversions** via `convert()` in `fx.ts` only
7. **Policy logic** in `policy.ts` only

### Adding a feature:
1. Add Prisma model fields → `npx prisma migrate dev`
2. Add Server Actions in `lib/actions/<feature>.ts`
3. Create Server Component page in `app/(app)/<feature>/page.tsx`
4. Link in sidebar (`app/(app)/layout.tsx`)
5. Run `npm run build`

### Common file locations:
- **Auth logic:** `lib/session.ts`, `lib/actions/auth.ts`, `middleware.ts`
- **Trip workflow:** `lib/actions/trips.ts`, `lib/policy.ts`
- **Expenses:** `lib/actions/expenses.ts`
- **Policy config:** `lib/actions/policy.ts`, `app/(app)/policy/`
- **Team mgmt:** `lib/actions/team.ts`, `app/(app)/team/`
- **Visa data:** `prisma/seed.ts` (VisaRequirement), `app/(app)/visa-guide/`

## Roadmap (Phase 2+)

- Flight/hotel booking (Duffel/Amadeus)
- Live FX rates
- M-Pesa Daraja / MTN MoMo payout execution
- WhatsApp + email notifications
- Receipt OCR, travel advisories, carbon reporting
- Postgres + multi-tenant hardening, SSO