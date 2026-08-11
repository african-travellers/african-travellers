# MVP Build Prompt — African Corporate Travel OS ("African Travellers OS")

> This is the executable build prompt for the MVP. Hand this to an engineer (or an AI coding agent)
> and the output should be a runnable product.

---

## Prompt

You are building the MVP of **African Travellers OS**, a B2B SaaS platform that is the
operating system for corporate travel within and out of Africa. Target customers are
African companies (SMEs to mid-market corporates, NGOs, consultancies) whose employees
travel for work — and who today manage trips over email, WhatsApp, and spreadsheets.

### Why Africa-specific (the differentiators to bake in from day one)

1. **Intra-Africa visa complexity** — a Kenyan travelling to Nigeria, a Ghanaian to Egypt:
   visa rules vary wildly (visa-free, visa-on-arrival, e-visa, embassy visa). The product
   must answer "what does my traveller need for this corridor?" instantly.
2. **Multi-currency reality** — budgets in KES/NGN/ZAR/GHS/USD, spend in local currencies,
   reporting normalized to a company base currency.
3. **Per diem culture** — most African corporates run per-diem-based travel allowances,
   not card-based expense programs. Per diem calculation is a first-class feature.
4. **Approval hierarchies** — travel is approval-heavy; policy-driven auto-approval under
   thresholds saves managers real time.
5. **Mobile money** — reimbursements and advances go out via M-Pesa/MTN MoMo/Airtel Money,
   not just bank transfer (MVP: capture the payout preference; integration comes later).

### MVP feature set (build all of these)

1. **Org onboarding & auth**
   - Company signup creates an Organization (name, HQ country, base currency) + first Admin user.
   - Email + password auth, secure session cookies, protected routes.
   - Roles: `ADMIN`, `TRAVEL_MANAGER`, `APPROVER`, `TRAVELLER`.

2. **Team management**
   - Admin/Travel Manager adds employees (name, email, role, employee grade, mobile-money payout preference).

3. **Trip requests & approval workflow**
   - Traveller creates a trip request: purpose, origin/destination (city + country), dates,
     estimated cost broken into flight / accommodation / ground, currency.
   - Policy engine evaluates the request:
     - Under the org's auto-approve threshold (in base currency) → auto-approved.
     - Over threshold or over category caps → routed to `PENDING_APPROVAL`, flagged with reasons.
   - Approvers see a queue; approve/reject with a comment. Status lifecycle:
     `PENDING_APPROVAL → APPROVED | REJECTED`, then `COMPLETED`.
   - Visa requirement for the corridor is shown on the trip automatically.

4. **Travel policy engine**
   - Per-org configurable: auto-approve threshold, max flight cost, max hotel/night,
     per diem daily rates by city tier (Tier 1 major hubs / Tier 2 / Tier 3), advance-booking rule.

5. **Expenses & per diem**
   - Per-trip expense log (category, amount, currency, note); converted to org base currency.
   - Automatic per diem entitlement = trip nights × tier rate for destination.
   - Trip cost summary: estimated vs actual vs per diem entitlement.

6. **Visa & entry requirements guide**
   - Seeded dataset of African corridor visa rules (visa-free / VOA / e-visa / visa required)
     covering the major business-travel corridors (KE, NG, ZA, GH, EG, ET, RW, TZ, UG, SN, CI, MA + US/UK/AE/CN as external destinations).
   - Lookup UI: passport country → destination → requirement + notes.

7. **Dashboard & reporting**
   - Org-level: total spend (base currency), spend by month, trips by status, top routes,
     pending approvals count, upcoming trips.
   - Simple visual bars (no heavy chart library needed for MVP).

### Explicitly OUT of MVP scope (phase 2+)

- Live flight/hotel search & booking (Amadeus/Duffel/Travelport integration)
- Live FX rates (use a static rate table with a clear swap point)
- M-Pesa/MoMo payout execution (Daraja/MTN APIs) — capture preference only
- WhatsApp/email notifications, receipt OCR, carbon reporting, mobile apps

### Tech stack

- **Next.js 15 (App Router) + TypeScript + React 19** — one deployable full-stack app
- **Tailwind CSS v4** — fast, consistent UI
- **Prisma ORM + SQLite** for the MVP (zero-setup local dev); schema is Postgres-ready —
  swap `provider` to `postgresql` for production (Neon/Supabase/RDS)
- **Auth**: bcryptjs password hashing + JWT session cookie (jose), Next.js middleware guards
- **Server Actions** for mutations; Server Components for data fetching
- Seed script: demo org, users for every role, policy, per diem tiers, visa corridor data, sample trips/expenses

### Data model (Prisma)

Organization, User, TravelPolicy, PerDiemRate (by tier), Trip, TripApproval, Expense,
VisaRequirement (global reference table). Money stored as integer minor units where practical;
FX via static table keyed by ISO currency code.

### Quality bar

- Type-safe end to end, `npm run build` passes.
- Seeded demo accounts documented in README (admin / approver / traveller).
- Every page functional — no dead links or placeholder screens.
- Clean, professional UI: sidebar layout, status badges, empty states.

### Deliverables

1. Runnable app: `npm install && npm run db:setup && npm run dev`
2. Updated README: product overview, demo logins, roadmap to phase 2.
