# Feature Prompt - Data, Analytics & AI

> Priority: **Tier 1-2**. The dashboard is spend-aggregate only. Add the decision-grade analytics buyers expect (compliance, benchmarks, variance) and the AI layer that differentiates (OCR, policy Q&A). Ship analytics first; OCR + Q&A are additive and share the same data plumbing.

## Goal

Turn captured data into insight: **policy-compliance analytics**, **route/cost benchmarks**, **receipt OCR** feeding autofill, and a **policy Q&A assistant**. Analytics must work purely inside the existing org-scoped Prisma + Dashboard stack; AI endpoints are provider-seam stubs executed when keys are present.

## Feature spec

### 1. Compliance analytics dashboard
- New page `/analytics` (ADMIN/TRAVEL_MANAGER):
  - **Compliance rate**: % of trips with zero `policyFlags`, by department and by traveller (6-month window), with drilldown to flagged trips.
  - **Out-of-policy spend**: base-currency sum of trips where `policyFlags` non-empty; break down by flag type (threshold exceed, hotel cap, flight cap, advance-booking violation).
  - **Department budgets**: per-department `monthlyBudget` vs actual spend (from trips + expenses in base), with utilisation bars and over-budget lists.
  - **Top routes** & spend by category: flight / accommodation / ground / per-diem; trend by month.
- Implementation: single `src/lib/services/analytics.ts` exporting `complianceOverview(orgId)`, `spendByCategory(orgId, range)`, `departmentBudgetUtilisation(orgId)`; a lightweight `/api/analytics` route + page consuming the same service (avoid a second query path).
- All figures use `convert()` at read time OR stored `convertedAmount` on expenses; document currency basis on the page header.

### 2. Route & cost benchmarks
- Derived from org data (no external feeds needed to ship): for each `origin->destination` corridor compute avg trip est cost, avg duration, median hotel rate (from expenses category ACCOMMODATION / nights), and `typicalBookingLeadDays` (approval-to-start gap where within policy).
- Surfaced on: analytics page (`Benchmarks` tab) and inline on the trip request form as "similar trips on this route averaged X base" using the current-org corridor aggregate.
- Fleet/hotel policy suggestions: compare averages vs caps; when median on a corridor is persistently above `maxHotelPerNight`, show a "review cap" call-out on the Policy page.

### 3. Receipt OCR (provider seam)
- `src/lib/services/ocr.ts`: `extractReceipt(path)` returning `{ merchant?, date?, total?, currency?, category? }`; default `MockOcr` parses a text field for demo; a `TesseractOcr`/provider key (e.g. `OCR_API_KEY`, `OCR_PROVIDER=openai|tesseract`) enables real extraction.
- In `addExpense`, when a receipt is uploaded and OCR is enabled, prefill amount/currency/category/merchant for review (never autosubmit). Store `expense.ocrData String?` (JSON snapshot) for later audit.
- Matching rule: if OCR total approximates user-entered amount (within 2%), mark expense `receiptMatches Boolean`; else flag "receipt amount differs".

### 4. Policy Q&A assistant
- `src/lib/services/assistant.ts`: `answerPolicyQuestion(orgId, question)`:
  - Semantic/retrieval over the org's `TravelPolicy` + `PerDiemRate` + template text: return the relevant rule + numeric answer (e.g. "What is the per diem for Tier 1 cities?" -> rate).
  - Deterministic fallback: keyword match over fields (`autoApproveThreshold`, `maxFlightCost`, `maxHotelPerNight`, `minAdvanceDays`, per-diem tiers), returning a plain-text answer; no LLM dependency required to ship.
  - If `OPENAI_API_KEY` set: optional LLM answer grounded on the same policy document with a system prompt, temperature 0.
- UI: policy page + trip form get a small `Ask` box; answers render as a card with the source rule cited.

## Data model (Prisma)

```prisma
// Analytics primarily derives from existing Trip / Expense / Department / Policy tables.
// OCR snapshots ride on existing Expense + new columns:
model Expense {
  // ...existing...
  ocrData        String? // JSON snapshot from OCR extract
  ocrStatus      String  @default("NONE") // NONE | EXTRACTED | MISMATCH
}
```
No new tables for benchmarks (computed). Assistant uses `TravelPolicy`/`PerDiemRate` as-is.

## Files

- Services: `src/lib/services/analytics.ts`, `src/lib/services/benchmarks.ts`, `src/lib/services/ocr.ts`, `src/lib/services/assistant.ts`
- Routes: `src/app/api/analytics/route.ts` (admin scoped), extend `src/app/exports/expenses/route.ts` + trip-request form for benchmark call-outs
- Page: `src/app/(app)/analytics/page.tsx` + sidebar link; Policy page "Ask" box + cap-review call-out
- Actions: `src/lib/actions/expenses.ts` (OCR hook), `src/lib/actions/assistant.ts`
- Tests: `tests/analytics.test.ts`, `tests/ocr.test.ts`, `tests/assistant.test.ts`

## Acceptance criteria

- [ ] Compliance dashboard renders drilldownable charts from org data; budget utilisation correct in base currency
- [ ] Benchmarks computed per corridor and surfaced on analytics + trip form
- [ ] OCR seam returns extractable preview; mismatch flag written when enabled
- [ ] Q&A answers policy numeric questions without external key; LLM path optional and grounded
- [ ] Every new read route is org-scoped; `npm run build` passes; unit tests green

## Out of scope

Third-party market-rate feeds (GDS pre-ticketing benchmarks), cross-org anonymized benchmark pool, full multilingual OCR, agentic travel booking assistant.