# Feature Prompt — Payments & Fintech Rails

> Priority: **Tier 2** but strategically critical. The MVP captures payout preferences and has MANUAL payout records; move to real money movement and a payments operations surface.

## Goal

Execute advances and reimbursements on **live mobile-money rails** (M-Pesa Daraja B2C, MTN MoMo) with a clear fallback to manual/bank, plus a payments dashboard to operate and trace money.

## Feature spec

### 1. PayoutProvider seam (concrete now)
- Central `src/lib/services/payouts.ts` with interface:
  ```ts
  type PayoutRequest = { provider: string; amountMinor: number; currency: string; phone: string; reference: string; }
  interface PayoutProvider { charge(req: PayoutRequest): Promise<{ ok: true; txId: string } | { ok: false; error: string }> }
  ```
- Implementations: `MpesaProvider` (Daraja B2C — env `DARAJA_CONSUMER_KEY`, `DARAJA_CONSUMER_SECRET`, `DARAJA_SHORTCODE`, `DARAJA_PASSKEY`, callback URL), `MomoProvider` (MTN MoMo collections/disbursement), `ManualProvider` (records, no network).
- Provider choice for a payout derives from `User.payoutMethod` (MPESA → number `payoutPhone`; MTN_MOMO → `payoutPhone`; BANK_TRANSFER → manual). All amounts normalized to minor units; currency conversion to the org base before disbursement where needed.
- New code path: marking an Advance PAID and reimbursing an ExpenseReport both call `charge()`; on success `Payout.status = SENT` + `reference` = `txId`; on failure → FAILED with retry option and manual override.

### 2. Payments dashboard
- New page `/payments` (ADMIN/TRAVEL_MANAGER): table of all `Payout` + `Reimbursement` rows with org scoping:
  - filters: status (PENDING/SENT/FAILED/MANUAL), provider, date, traveler;
  - KPIs: total paid this month (base), failed count, pending advances, average settlement latency;
  - action buttons: retry failed, mark manual, void.
- Webhook/inbound callback route: `POST /api/payments/webhook/:provider` → reconcile Payout by reference when status arrives (deduplicate by provider txId); verifies signature with provider secret.

### 3. Virtual cards (future-ready)
- Add `VirtualCard` model + provider seam (`CardProvider`) with `issueCard`, `freezeCard`, `unfreezeCard`, `closeCard`. Admin issues a card for a traveller with a spend limit (base); card transactions (via a future integrations feed) surface in expenses. No real issuer wired — MANUAL/STUB provider only, documented as the extension point for e.g. a UAE/UK or KE fintech partner.

### 4. Settlement & money ops
- Make reconciliation and reimbursement codependent: reconcile blocks while reimbursements are PENDING; after all Payouts for a report resolve, permit final reconciliation.
- Show payout history on the advance section, expense report detail, and a traveller's "money" view.

## Data model (Prisma)

```prisma
// Payout already exists: extend or generalize to Reimbursement-style rows:
model Payout {
  id        String   @id @default(cuid())
  advanceId String
  provider  String   @default("MANUAL")
  reference String?  // provider tx id
  status    String   @default("PENDING")
  error     String?
  createdAt DateTime @default(now())
  updatedAt DateTime @default(now()) @updatedAt
}
// Reimbursement (from expense-reports prompt) shares the same shape.

model VirtualCard {
  id           String   @id @default(cuid())
  orgId        String
  userId       String
  provider     String   @default("STUB")
  externalId   String?
  last4        String?
  status       String   @default("PENDING") // ACTIVE | FROZEN | CLOSED
  spendLimit   Float?   // base currency
  createdAt    DateTime @default(now())
  expiresAt    DateTime?
}
// User: payoutMethod already exists. Optionally Payout.virtualCardId for card-funded reimbursements.
```

## Env vars

```
DARAJA_CONSUMER_KEY / DARAJA_CONSUMER_SECRET / DARAJA_SHORTCODE / DARAJA_PASSKEY / DARAJA_CALLBACK_URL
MOMO_API_KEY / MOMO_USER_ID / MOMO_SUBSCRIPTION_KEY / MOMO_TARGET_ENV / MOMO_CALLBACK_URL
PAYMENTS_SECRET  // signature verification for inbound webhooks
```

## Files

- `src/lib/services/payouts.ts` (interface + 3 providers), `src/lib/services/payments.ts` (org ops queries), extend `src/lib/services/advances.ts` + expense-reports service to call `charge()`
- Routes: `src/app/api/payments/route.ts` (list), `src/app/api/payments/[id]/route.ts` (retry/void), `src/app/api/payments/webhook/[provider]/route.ts`
- Page `src/app/(app)/payments/page.tsx` + sidebar link; advance + report sections show payout lineage
- Config panel (Policy page or Settings) mapping payoutMethod→provider and sandbox/test toggles
- Tests: `tests/payouts.test.ts` (provider selection, amount normalization, retry logic)

## Acceptance criteria

- [ ] Approving an advance triggers a live M-Pesa B2C charge when configured, else creates MANUAL record
- [ ] Reimbursement `M-Pesa`/`MTN MoMo` charge works from an approved expense report
- [ ] Webhook route marks payouts SENT/FAILED idempotently and is auth-guarded
- [ ] Payments dashboard filters, KPI cards, and retry/manual/void actions work org-scoped
- [ ] FAILED payouts retryable; no double-charge (idempotency key per attempt)
- [ ] Tests + `npm run build` pass

## Out of scope

Live virtual-card issuance (stub), multi-currency settlement to bank accounts via SWIFT, treasury/forex hedging, card transaction streams into expenses, SEPA/etc European rails.