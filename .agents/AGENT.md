# African Travellers OS - Agent Configuration

## Project Overview

**African Travellers OS** is a B2B SaaS platform for African companies managing corporate travel. It handles trip requests, policy-driven approvals, multi-currency expenses, per diems, and intra-Africa visa guidance — all in one platform.

**Target Users:** African SMEs, mid-market corporates, NGOs, consultancies whose employees travel for work.

**Key Differentiators (Africa-specific):**
- Intra-Africa visa complexity (visa-free/VOA/e-visa/embassy visa by corridor)
- Multi-currency reality (budget in USD, spend in NGN, report in KES)
- Per diem culture (daily allowances by city tier, not card programs)
- Approval hierarchies with policy-driven auto-approval
- Mobile money payout preferences (M-Pesa, MTN MoMo, Airtel Money)

## Tech Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4
- **Database:** Prisma ORM + SQLite (dev) → PostgreSQL (production)
- **Auth:** JWT session cookies (jose + bcryptjs) + Next.js middleware guards
- **Mutations:** Server Actions
- **Data Fetching:** Server Components

## Project Structure

```
src/
├── app/
│   ├── (auth)/          # Auth routes (login, signup)
│   │   ├── login/
│   │   └── signup/
│   ├── (app)/           # Protected app routes
│   │   ├── dashboard/   # Org dashboard with spend analytics
│   │   ├── trips/       # Trip CRUD + details + new trip form
│   │   ├── approvals/   # Approver queue with approve/reject
│   │   ├── expenses/    # Per-trip expense logging
│   │   ├── policy/      # Travel policy configuration
│   │   ├── team/        # Team member management
│   │   ├── visa-guide/  # Visa corridor lookup
│   │   └── layout.tsx   # App shell with sidebar
│   ├── layout.tsx       # Root layout
│   ├── page.tsx         # Landing page (redirects to login/dashboard)
│   └── globals.css
├── components/
│   ├── ui.tsx           # Reusable UI components (Button, Card, Badge, etc.)
│   └── SubmitButton.tsx # Loading state submit button
├── lib/
│   ├── db.ts            # Prisma client singleton
│   ├── session.ts       # JWT session management
│   ├── policy.ts        # Policy evaluation engine
│   ├── fx.ts            # FX conversion (static rates)
│   ├── format.ts        # Currency/date formatting
│   ├── countries.ts     # Country/currency helpers
│   └── actions/
│       ├── auth.ts      # Auth server actions
│       ├── trips.ts     # Trip CRUD + approval actions
│       ├── expenses.ts  # Expense logging
│       ├── policy.ts    # Policy CRUD
│       └── team.ts      # Team management
├── middleware.ts        # Auth route guards
└── prisma/
    ├── schema.prisma    # Database schema
    └── seed.ts          # Demo data seeding
```

## Database Schema (Prisma)

Key models:
- **Organization** — Company, base currency, HQ country
- **User** — Employee with role (ADMIN/TRAVEL_MANAGER/APPROVER/TRAVELLER), grade, mobile money preference
- **TravelPolicy** — Auto-approve threshold, flight/hotel caps, per diem tier rates, advance booking days
- **PerDiemRate** — Daily rates by city tier (Tier 1/2/3)
- **Trip** — Request with origin/destination/dates, estimated costs, status, policy flags
- **TripApproval** — Audit trail of approvals/rejections with comments
- **Expense** — Actual spend per trip (category, amount, currency, converted to base)
- **VisaRequirement** — Global reference table for visa corridors

## Development Commands

```bash
npm install              # Install dependencies
npm run db:setup         # Create SQLite DB + run seed
npm run dev              # Start dev server (port 3000)
npm run build            # Type-check + build
npm run lint             # ESLint
```

## Demo Accounts (password: `demo1234`)

| Email | Role |
|-------|------|
| admin@safarico.demo | Admin |
| approver@safarico.demo | Approver |
| traveller@safarico.demo | Traveller |

## Key Implementation Patterns

### Server Actions Pattern
All mutations use Server Actions in `src/lib/actions/*.ts`:
```typescript
// src/lib/actions/trips.ts
export async function createTrip(data: TripInput) {
  const session = await getSession()
  // validate, evaluate policy, create trip + approvals
}
```

### Policy Engine
`src/lib/policy.ts` evaluates trip requests against org policy:
- Auto-approves if under threshold AND within category caps
- Returns specific violation reasons for approver queue

### FX Conversion
`src/lib/fx.ts` provides `convert(amount, from, to)` using static rates — swap provider without touching callers.

### Auth
- `src/lib/session.ts`: `getSession()`, `createSession()`, `destroySession()`
- `middleware.ts`: Protects `(app)/` routes, redirects to `/login`

### UI Components
`src/components/ui.tsx` provides: Button, Card, Badge, Input, Select, Table, Modal, Sidebar, StatusBadge, CurrencyInput

## Roadmap (Phase 2+)

1. **Flight/hotel search & booking** — Duffel/Amadeus integration
2. **Live FX rates** — Replace static table with provider API
3. **Mobile money payouts** — M-Pesa Daraja / MTN MoMo APIs
4. **Notifications** — WhatsApp + email for approvals/trip reminders
5. **Receipt OCR, travel advisories, carbon reporting**
6. **Postgres + multi-tenant hardening, SSO**

## Agent Instructions

### When working on this project:
1. **Always run `npm run build` after changes** to verify type safety
2. **Follow Server Actions pattern** for all mutations
3. **Use Server Components** for data fetching (no client-side data fetching)
4. **Maintain type safety** end-to-end (Prisma → Server Actions → Components)
5. **Use existing UI components** from `src/components/ui.tsx`
6. **Static FX rates** in `fx.ts` — don't hardcode conversions in components
7. **Policy evaluation** lives in `policy.ts` — don't duplicate logic

### Common Tasks:

**Add a new page:**
1. Create page in `src/app/(app)/<feature>/page.tsx`
2. Add Server Component for data fetching
3. Add Server Actions in `src/lib/actions/<feature>.ts`
4. Link in sidebar (`src/app/(app)/layout.tsx`)

**Add a new database field:**
1. Update `prisma/schema.prisma`
2. Run `npx prisma migrate dev`
3. Update types/actions/components as needed

**Modify policy logic:**
1. Edit `src/lib/policy.ts`
2. Update tests if any
3. Verify with `npm run build`

### Code Style:
- TypeScript strict mode
- No `any` types
- Server Components by default, `'use client'` only when needed
- Tailwind v4 classes (no `@apply`)
- Prisma models use PascalCase, fields camelCase