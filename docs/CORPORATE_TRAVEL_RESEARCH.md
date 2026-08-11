# Corporate Travel Management — Research Summary

Research date: July 2026. This document grounds African Travellers' feature
roadmap in how corporate travel & expense (T&E) management actually works and
what leading platforms (SAP Concur, Navan, TravelPerk) offer.

## The end-to-end T&E lifecycle

Industry guides describe the process as roughly eight steps from request to
ledger:

1. **Travel request** — employee submits destination, dates, purpose, and
   estimated costs.
2. **Approval** — policy rules route the request: auto-approval for low-risk,
   compliant trips; multi-level chains (manager → finance) for exceptions or
   high spend.
3. **Booking** — flights/hotels/ground booked through an integrated tool that
   surfaces in-policy options (Amadeus/Sabre/Duffel inventory).
4. **Pre-trip funding** — per diem entitlements calculated; cash advances
   issued where card programs are not the norm (dominant pattern in Africa).
5. **In-trip capture** — expenses and receipts captured as they occur; policy
   violations flagged in real time. Duty-of-care: know where travellers are.
6. **Expense report approval** — approver reviews with out-of-policy items
   highlighted.
7. **Reimbursement / reconciliation** — out-of-pocket spend reimbursed,
   advances reconciled against actuals.
8. **Accounting sync** — data flows to the ledger with GL codes/cost centers
   (CSV export as the minimum viable integration).

## What the market leaders emphasize

- **Policy enforcement & compliance**: automated real-time policy checks and
  multi-level approval workflows (SAP Concur's flagship strength).
- **Integrated T&E**: booking + expense in one flow to reduce friction
  (Navan's differentiator).
- **Mobile-first**: travellers live on their phones; per diem and
  multi-currency support across 150+ countries (Concur mobile).
- **Duty of care & audit trails**: traveller location awareness, document
  compliance, and full decision history are enterprise buying criteria.
- **AI**: booking assistants, policy Q&A, spend advisories (emerging tier).

## Feature mapping for African Travellers

| Lifecycle stage | Status in this codebase |
| --- | --- |
| Travel request | ✅ Trip requests with estimated costs, emergency contact |
| Policy engine | ✅ Thresholds, caps, advance-booking, per diem tiers |
| Approval workflow | ✅ 1- or 2-level chains, four-eyes rule, audit trail |
| Booking | 🔜 Phase 3 (Duffel/Amadeus integration points documented) |
| Pre-trip funding | ✅ Per diem entitlement + cash-advance workflow (request → approve → pay), mobile-money payout preferences |
| In-trip capture | ✅ Multi-currency expenses with receipt attachments; ✅ travelling-now view; ✅ visa corridor guidance |
| Expense approval | ✅ Manager visibility; per-trip logs (dedicated expense-report states: roadmap) |
| Reimbursement | Partial — advances reconcile against actuals manually |
| Accounting sync | ✅ CSV export (trips + expenses); GL-code mapping: roadmap |
| Duty of care | ✅ Passport expiry tracking, emergency contacts, travelling-now |
| Notifications | ✅ In-app + email outbox (delivery worker pluggable) |

## Sources

- [Payhawk — Corporate Travel Management: From Request to Reconciliation](https://payhawk.com/en-us/business-travel-expenses)
- [Ramp — Travel & Expense Management: A Complete Guide](https://ramp.com/blog/travel-and-expense-management)
- [Engine — Travel and expense process management](https://engine.com/business-travel-guide/travel-and-expense-process)
- [Fyle — Streamline Your Travel Request Approval Workflow](https://www.fylehq.com/blog/streamline-travel-request-approval-workflow-guide)
- [Tekpon — Best Corporate Travel Management Software 2026](https://tekpon.com/insights/saas-operations/strategy/best-corporate-travel-management-software/)
- [Travel Code — Corporate Travel Booking Tool Comparison 2026](https://travel-code.com/news/corporate-travel-booking-tool-comparison-2026)
- [itilite — SAP Concur Alternatives](https://www.itilite.com/blog/concur-alternatives)
