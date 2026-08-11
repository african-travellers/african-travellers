# Feature Prompt — Formal Expense Reports & Per-Trip Settlement

> Priority: **Tier 1 (highest impact)**. Completes the missing "expense report → approval → reimbursement" leg of the T&E lifecycle that buyers (Concur/Navan) evaluate. Today expenses log straight into a per-trip list with no approval or reimbursement state.

## Goal

Give orgs a first-class **expense report** workflow: a traveller bundles a trip's expenses into a report, submits it for approval, gets it approved/rejected with out-of-policy highlights, and finance marks it **reimbursed**. Add a per-trip **settlement view** that reconciles paid advances, the automated per-diem entitlement, and actual spend into one reimburse/recover summary.

## Why now

- Expense capture exists, but there is no `SUBMITTED → APPROVED → REIMBURSED` lifecycle — the single biggest enterprise-T&E gap.
- Advances and expenses are settled manually via `reconcileTrip`; travellers and finance lack a pre-close-out "who owes whom" number that includes per diem.
- Report-level policy flags (meals over per-diem, missing receipts) mirror the existing trip policy engine and reuse familiar patterns.

## Feature spec

### 1. ExpenseReport model (multi-tenant, org-scoped)
- Belongs to exactly one **Trip** and one requester (the trip's traveller).
- Status enum: `DRAFT | SUBMITTED | APPROVED | REJECTED | REIMBURSED`.
- Line items are existing `Expense` rows linked to the report via `reportId` (an expense belongs to at most one report; unassigned expenses are `reportId = null`).
- Store a snapshot of the computed totals at submit time: `totalAmount`, `perDiemEntitlement`, `advancesPaid`, `balance` (all in base currency) so the report is immutable after decision.
- Fields: `submittedAt`, `decidedById`, `decidedAt`, `decisionNote`, `reimbursedAt`, `reimbursementReference`.
- Non-reimbursable notes: an optional `note` per report.

### 2. Report creation & edit (DRAFT)
- Traveller picks a **completed or approved** trip with zero ORPENED reports (one report per trip, reopenable only while DRAFT).
- Auto-adds all unallocated expenses of that trip; allow removing items / adding free-form "off-book" line amounts (e.g. per-diem daily payment not in the expense log).
- Live summary while editing: line total, converted to base currency, per-diem entitlement (nights × destination tier rate from `PerDiemRate`), advances paid (from `Advance.status = PAID`), projected balance.
- Missing-receipt warnings per line (no `receiptPath`).

### 3. Submit & policy flags (SUBMITTED)
- On submit: forbid empty reports; run `evaluateReport` (new pure function, sibling of `evaluatePolicy`):
  - MEALS spend in base > per-diem entitlement → flag `Meals exceed per-diem entitlement by X`.
  - Any line without a receipt → flag `N line(s) missing receipts`.
  - Any line without a note → flag `N line(s) missing notes`.
- Store flags on the report (`policyFlags` text, newline-separated, mirroring `Trip.policyFlags`) and snapshot totals.
- Notify all `approverIds(orgId)` (excluding requester): in-app + email outbox (`type: EXPENSE_REPORT_SUBMITTED`).

### 4. Approve / reject (APPROVED | REJECTED)
- Approvers include `ADMIN`, `TRAVEL_MANAGER`, `APPROVER` (reuse `approverIds()`). A traveller cannot decide on their own report.
- Single-level decision with optional comment; full `AuditLog` entries `EXPENSE_REPORT_APPROVED` / `EXPENSE_REPORT_REJECTED`; notify requester.
- One reopen path: finance can **return** an APPROVED/REJECTED report to DRAFT? No — keep it simple: REJECTED is terminal in MVP; rejected reports may be re-created. (Document as roadmap: RETURN_TO_DRAFT.)

### 5. Reimburse (REIMBURSED)
- Only `ADMIN` / `TRAVEL_MANAGER`. Requires report status APPROVED and trip reconciled or explicit override.
- Creates a `Payout`-style record scoped to the report: `Reimbursement` model (`provider: MANUAL | MPESA | MTN_MOMO`, status same as `Payout`). If `balance >= 0`, reimburse employee; if `balance < 0`, record recovery intent (employee owes org) — no payout, but flagged in the report.
- Marks `reimbursedAt`, `reimbursementReference`; audit `EXPENSE_REPORT_REIMBURSED`; notify requester.

### 6. Per-trip settlement view (standalone, reusable)
- Extend the settlement computation so it is **not only a finance close-out**: a live `TripSettlement` shown on the trip page and on the report page:
  - `perDiemEntitlement = nights × tierRate` (base).
  - `actualSpend` = sum of converted expenses assigned or not yet assigned to a report.
  - `advancesPaid` = sum of PAID advances.
  - `net = advancesPaid + perDiemEntitlement − actualSpend`; positive → traveller can claim; negative → traveller repays.
- Keep `computeSettlement` exported and unit-tested; add per-diem as a component.

## Data model (Prisma)

```prisma
enum ExpenseReportStatus {
  DRAFT
  SUBMITTED
  APPROVED
  REJECTED
  REIMBURSED
}

model ExpenseReport {
  id            String              @id @default(cuid())
  orgId         String
  org           Organization        @relation(fields: [orgId], references: [id], onDelete: Cascade)
  tripId        String
  trip          Trip                @relation(fields: [tripId], references: [id], onDelete: Cascade)
  requesterId   String
  requester     User                @relation("expenseReports", fields: [requesterId], references: [id], onDelete: Cascade)
  status        ExpenseReportStatus @default(DRAFT)
  note          String?
  policyFlags   String              @default("")
  totalAmount   Float               @default(0)
  perDiemEntitlement Float         @default(0)
  advancesPaid   Float              @default(0)
  balance        Float              @default(0)
  currency      String
  decidedById   String?
  decidedAt     DateTime?
  decisionNote  String?
  submittedAt   DateTime?
  reimbursedAt  DateTime?
  reimbursementReference String?
  createdAt     DateTime            @default(now())
  updatedAt     DateTime            @default(now()) @updatedAt

  expenses      Expense[]
  reimbursements Reimbursement[]

  @@index([orgId, status])
  @@index([tripId])
}

model Reimbursement {
  id         String   @id @default(cuid())
  reportId   String
  report     ExpenseReport @relation(fields: [reportId], references: [id], onDelete: Cascade)
  amount     Float
  currency   String
  provider   String   @default("MANUAL") // MANUAL | MPESA | MTN_MOMO
  reference  String?
  status     String   @default("PENDING") // PENDING | SENT | FAILED | MANUAL
  error      String?
  createdAt  DateTime @default(now())
}

// and on Expense:
//   reportId String?  → relation to ExpenseReport
// ExpenseReport requires relations on Organization/Trip/User per existing patterns.
```

## Files to create/change

- `prisma/schema.prisma` (+ 2 models, `Expense.reportId`, `User.expenseReports`)
- `src/lib/services/expense-reports.ts` — `computeReportSummary`, `evaluateReport`, `createReport`, `submitReportForUser`, `decideReportForUser`, `reimburseReportForUser`, `reportById`
- `src/lib/services/settlement.ts` (or extend `reconciliation.ts`) — per-di'd settlement including per-diem
- `src/lib/actions/expense-reports.ts` — `saveReportDraft`, `submitReport`, `decideReport`, `reimburseReport` (Server Actions, `FormState` pattern)
- `src/app/(app)/expense-reports/page.tsx` (+ `/new`, `/[id]`) — list w/ filters + create + detail w/ decision actions
- Sidebar link in `src/app/(app)/layout.tsx`'s `AppShell`
- Trip page: `Expense report` card with create link + settlement summary
- API: `GET|POST /api/expense-reports`, `GET /api/expense-reports/:id`, `POST /api/expense-reports/:id/submit|approve|reject|reimburse` (mirror trips routes)
- `src/lib/services/notifications.ts` — add `EXPENSE_REPORT_*` types
- Vitest: `tests/expense-reports.test.ts`

## Roles & permissions

| Action | Roles |
| --- | --- |
| Create/edit draft, submit | Trip requester (traveller) |
| View org reports | All org members (read) |
| Approve / reject | ADMIN, TRAVEL_MANAGER, APPROVER (not self) |
| Reimburse | ADMIN, TRAVEL_MANAGER |

## API contract

- `GET /api/expense-reports` → `{ data, meta }` (org-scoped, status filter)
- `POST /api/expense-reports` body `{ tripId }` → creates DRAFT
- `GET /api/expense-reports/:id` → report + expenses + settlement
- `POST /api/expense-reports/:id/submit` → status SUBMITTED
- `POST /api/expense-reports/:id/approve|reject` → body `{ comment }`
- `POST /api/expense-reports/:id/reimburse` → REIMBURSED + Reimbursement row

## Acceptance criteria

- [ ] One DRAFT report per trip; reusing a trip with an existing non-DRAFT report is blocked
- [ ] Editing updates the live summary; submit freezes totals and flags
- [ ] Approval/rejection follows the roles matrix; audit + notification + outbox on every transition
- [ ] Reimburse records a MANUAL/M-Pesa record and reassigns balance; negative balance flagged as recovery
- [ ] Trip page and report page both render the settlement summary (per-diem included)
- [ ] All GET route data org-scoped; mutations revalidate `/expense-reports` and `/trips/[id]`
- [ ] `npm run build` passes; Vitest covers `evaluateReport` and settlement math

## Out of scope (roadmap)

- Return-to-draft workflow, receipt OCR, live payment rails (see 06-payments-fintech.md), accounting journal export (04-accounting-vat.md), expense-report delegation.