# Feature Prompt — VAT / Tax Handling & Accounting Sync

> Priority: **Tier 1**. African corporates operate across divergent VAT/withholding regimes (Kenya 16%, Nigeria 7.5%, Ghana 15%, etc.), tax-inclusive receipts, and need GL-ready exports. Today only the org base currency + CSV export exist.

## Goal

Add per-country VAT awareness to expenses and per-di'd reporting, plus GL-code mapping and journal-format exports (QuickBooks/Xero/CSV) so finance can plug expenses straight into the ledger.

## Feature spec

### 1. Tax metadata on expenses
- Every `Expense` gets: `taxRate Float?` (e.g. 0.16), `taxAmount Float?` (converted base), `taxInclusive Boolean @default(true)` (receipt already includes tax) and optional `taxSource String?` ("VAT" | "WITHHOLDING" | "NONE").
- `addExpense` gains optional inputs: `taxRate`, `taxInclusive`. On save, compute:
  - if `taxInclusive`: `taxAmount = amount − amount/(1+rate)`, tax-exclusive base = converted net.
  - if not inclusive: tax excluded, report tax-addable columns so imports can add VAT later.
- Store both gross (existing `convertedAmount`) and taxable/tax-exclusive derived values so CSV/journal exports are accurate without re-conversion.

### 2. VAT & withholding reference
- Seeded reference table `TaxRule`: `country` (ISO-2), `vatRate Float`, `withholdingRate Float?`, `withholdingApplies` enum (`NONE|DOMESTIC|INTERNATIONAL`), `effectiveFrom DateTime?`.
- On expense capture, if the expense currency country is known, prefill tax fields from `TaxRule`; traveller can override.
- Org-level default `taxTreatAsInclusive Boolean` in `TravelPolicy` (or Organization settings row).

### 3. GL-code mapping
- New table `GlMapping` per org: `ExpenseCategory` → `glAccount String`, `glDescription String?`, `departmentId String?`.
- CSV export of expenses/trips gains columns: `glAccount`, `glCode` (from department), `taxRate`, `taxAmount`, `netAmount`, `grossAmount` (base).
- `Department.glCode` already exists — join it in exports.

### 4. Journal-format exports
- New export formats on the expenses/trips export routes:
  - **QuickBooks CSV** (vendor-style Journal Entry: Date, Account, Memo, Amount, Tax ID, Class/Dept).
  - **Generic journal CSV**: `date, department, glCode, glAccount, amountBase, taxBase, category, reportId, tripId`.
- Export scope filters: date range, department, category, trip status, expense-report status (`REPORTED/UNREPORTED`).
- Optionally a **dry-run webhook** seam `src/lib/services/accounting.ts` with `exportJournal()` and a `pushJournal(orgId, entries)` stub awaiting a real Xero/QuickBooks OAuth integration.

## Data model (Prisma)

```prisma
model TaxRule {
  id                  String @id @default(cuid())
  country             String // ISO-2
  vatRate             Float
  withholdingRate     Float?
  withholdingApplies  String @default("NONE") // NONE | DOMESTIC | INTERNATIONAL
  effectiveFrom       DateTime?
  @@unique([country])
}
// Expense: + taxRate Float?, taxAmount Float?, taxInclusive Boolean @default(true), taxSource String?
// GlMapping: id, orgId, category (ExpenseCategory), glAccount, glDescription?, departmentId?; @@unique([orgId, category, departmentId])
// Organization or TravelPolicy: taxFromReference Boolean @default(true), taxRecorded Boolean @default(false)
```

## Files

- `src/lib/services/accounting.ts` — `vatForCountry`, `computeTaxFields(amount, currency, rate, inclusive)`, `buildJournalRows(...)`, `renderQuickBooksCsv(rows)`
- `src/lib/services/taxes.ts` (or fold into accounting) — TaxRule access + org defaults
- `src/lib/actions/expenses.ts` — tax input parsing (field `taxRate`, `taxInclusive`)
- `src/lib/actions/policy.ts` + Policy page — org tax defaults
- Export routes `src/app/exports/expenses/route.ts` (+ trips) — format selector `?format=csv|quickbooks|journal`
- Tax rules seeded in `prisma/seed.ts`
- Policy page UI: GL mapping editor (category → account per department)
- Tests: `tests/accounting.test.ts` (tax math, journal grouping, CSVs)

## Acceptance criteria

- [ ] Expenses capture optional tax metadata with correct gross/net math (both inclusive & exclusive cases)
- [ ] TaxRule seeded for at least KE/NG/GH/ZA/UG/TZ/ET/EG/RW
- [ ] GL mapping editable per org; used in every export
- [ ] QuickBooks + journal CSV export endpoints work with date/dept/category filters
- [ ] Accounting service is unit-tested; `npm run build` passes

## Out of scope

QuickBooks/Xero OAuth push (webhook seam only), e-invoicing compliance engines, country-specific tax report filings.

---

# Feature Prompt — Multi-Traveller (Group) Trips & Cost Allocation

> Priority: **Tier 2**. Delegations, team offsites, and client visits involve several employees under one booking. Today a Trip has a single `requester`.

## Goal

Let one trip request cover **multiple travellers** with per-attendee costs, a single approval chain, per-traveller expenses/advances, and cost attribution to departments.

## Feature spec

### 1. Attendees on a Trip
- New join model `TripAttendee`: `tripId`, `userId`, `role` (enum-ish string: `REQUESTER|ATTENDEE`), `allocatedFlight Float?`, `allocatedHotel Float?`, `allocatedGround Float?`, `currency String`.
- Backward compatible: existing single-traveller trips = one `TripAttendee(role: REQUESTER)` row (seed/migration backfills `requesterId`).
- UI: trip request form gains "Add travellers" — pick active org members; defaults allocate 100% of each est-cost bucket to the requester, editable per attendee (split percentages or amounts; must reconcile to total within tolerance).

### 2. Policy & approval
- `evaluatePolicy` now evaluates **total estimated cost** (all attendees) for threshold, plus per-attendee category caps using each attendee's allocated amounts. Keep `TripCostInput` compatible (add optional `attendees?: AllocInput[]`).
- Approval chain unchanged (1 or 2 levels) — the whole group is approved/rejected together. Visa guidance uses the destination; passport-country checks become per attendee (flag any attendee whose passport country × destination corridor differs from requester's).
- Notification to **all attendees** on submit/decide.

### 3. Per-attendee money
- Expenses & advances become optionally attendee-scoped: add `attendeeId String?` to `Expense` and `Advance` (nullable; null = requester for backward compat).
- Per-diem entitlement computed per attendee (nights × tier) in settlement views; settlement summary shows per-attendee rows.
- Dashboards sum ranks by all attendees (spend attribution to attendees' departments).

### 4. Cost attribution
- `TripAttendee` gets `departmentId String?` (else falls back to attendee's department).
- Reports/exports: cost per attendee and per department columns; department budget bars include attributed amounts.

## Data model (Prisma)

```prisma
model TripAttendee {
  id               String @id @default(cuid())
  tripId           String
  trip             Trip   @relation(fields: [tripId], references: [id], onDelete: Cascade)
  userId           String
  user             User   @relation(fields: [userId], references: [id], onDelete: Cascade)
  role             String @default("ATTENDEE") // REQUESTER | ATTENDEE
  allocatedFlight  Float? // in trip.currency
  allocatedHotel   Float?
  allocatedGround  Float?
  departmentId     String?
  @@unique([tripId, userId])
}
// Trip: keep requesterId (backfilled); add @@relation to attendees
// Expense / Advance: + attendeeId String?
```

## Files

- `prisma/schema.prisma` — TripAttendee, backfill migration for existing trips
- `src/lib/services/trips.ts` — attendee create/update/split validation, per-attendee visa/passport checks
- `src/lib/policy.ts` — group-aware evaluation
- `src/lib/actions/trips.ts` + `src/app/(app)/trips/new/NewTripForm.tsx` — attendee picker + allocation inputs
- Trip detail page — attendee table, per-attendee settlement, per-attendee expense/advance filters
- `src/lib/services/settlement.ts` — per-attendee computation
- API: attendees nested under existing trip routes (`GET|POST /api/trips/:id/attendees`)

## Acceptance criteria

- [ ] Create trip with 2+ attendees confirmed; allocations reconcile to totals
- [ ] Existing single-traveller trips render identically after migration
- [ ] Policy flags correct at group + per-attendee level
- [ ] Expenses/advances can be attributed to an attendee; settlement shows per-attendee rows
- [ ] Notifications reach all attendees; exports include attendee + department attribution
- [ ] `npm run build` passes; Vitest covers allocation validation and group policy math

## Out of scope

Per-attendee booking (one PNR per traveller), seat selection, and hotel room-splitting logic.