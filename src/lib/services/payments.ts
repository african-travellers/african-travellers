// Payments operations: advance payouts via the PayoutProvider seam, plus
// org-scoped queries powering the /payments dashboard.
import type { Advance, User } from "@prisma/client";
import { db } from "@/lib/db";
import { chargePayout } from "./payouts";

/**
 * Executes (or records) the payout for an advance being marked PAID.
 * Returns the Payout row; never throws — failures are recorded on the row.
 */
export async function executePayout(advance: Advance, recipient: User) {
  const result = await chargePayout(recipient.payoutMethod, {

    amount: Math.round(advance.amount),
    currency: advance.currency,
    phone: recipient.payoutPhone ?? "",
    reference: `adv:${advance.id}:1`,
    metadata: { purpose: `Travel advance ${advance.id.slice(-8)}`, payeeNote: "African Travellers advance payout" },
  });

  return db.payout.create({
    data: {
      advanceId: advance.id,
      provider: result.provider,
      status: result.status,
      reference: result.reference ?? null,
      error: result.error ?? null,
    },
  });
}

/** Retry a FAILED advance payout (new idempotency key = attempt count). */
export async function retryAdvancePayout(payout: {
  id: string;
  advanceId: string;
}): Promise<{ status: string; error?: string | null } | { id: string; status: string }> {
  const advance = await db.advance.findUnique({ where: { id: payout.advanceId } });
  if (!advance) return { status: "FAILED", error: "Advance not found." };
  const recipient = await db.user.findUnique({ where: { id: advance.requesterId } });
  if (!recipient) return { status: "FAILED", error: "Advance owner not found." };
  const attempts = await db.payout.count({ where: { advanceId: advance.id } });
  const result = await chargePayout(recipient.payoutMethod, {
    amount: Math.round(advance.amount),
    currency: advance.currency,
    phone: recipient.payoutPhone ?? "",
    reference: `adv:${advance.id}:${attempts + 1}`,
    metadata: { purpose: `Travel advance ${advance.id.slice(-8)} (retry)` },
  });
  return db.payout.update({
    where: { id: payout.id },
    data: {
      provider: result.provider,
      status: result.status,
      reference: result.reference ?? null,
      error: result.error ?? null,
    },
  });
}

export async function markPayoutManual(payoutId: string, orgId: string) {
  return db.payout.updateMany({
    where: { id: payoutId, status: "FAILED" },
    data: {
      status: "MANUAL",
      provider: "MANUAL",
      error: null,
      reference: `Manual override ${new Date().toISOString().slice(0, 10)}`,
    },
  });
}

export async function voidPayout(payoutId: string, orgId: string) {
  const payout = await db.payout.findUnique({ where: { id: payoutId } });
  if (!payout) return { status: "FAILED", error: "Payout not found." };
  const advance = await db.advance.findUnique({ where: { id: payout.advanceId } });
  const trip = advance && await db.trip.findUnique({ where: { id: advance.tripId } });
  if (!trip || trip.orgId !== orgId) return { status: "FAILED", error: "Payout not found in this org." };
  return db.payout.update({
    where: { id: payoutId },
    data: { status: "FAILED", error: "Voided by finance." },
  });
}

export type PaymentRow = {
  id: string;
  kind: "Payout" | "Reimbursement";
  advanceId: string | null;
  amount: number;
  currency: string;
  provider: string;
  reference: string | null;
  status: string;
  error: string | null;
  createdAt: Date;
  tripId: string | null;
  destinationCity: string | null;
  travellerName: string;
};

/** Org-scoped union of advance Payouts and report Reimbursements. */
export async function listPayments(
  orgId: string,
  opts: { status?: string; provider?: string } = {}
): Promise<PaymentRow[]> {
  const [payouts, reimbursements] = await Promise.all([
    db.payout.findMany({
      where: {
        advance: { trip: { orgId } },
        ...(opts.status ? { status: opts.status } : {}),
        ...(opts.provider ? { provider: opts.provider } : {}),
      },
      include: { advance: { include: { trip: { select: { destinationCity: true, id: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.reimbursement.findMany({
      where: {
        report: { orgId },
        ...(opts.status ? { status: opts.status } : {}),
        ...(opts.provider ? { provider: opts.provider } : {}),
      },
      include: { report: { include: { trip: { select: { destinationCity: true, id: true } }, requester: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  ]);

  const requesterIds = [
    ...payouts.map((p) => p.advance.requesterId),
    ...reimbursements.map((r) => r.report.requesterId),
  ];
  const names = await db.user.findMany({
    where: { id: { in: requesterIds } },
    select: { id: true, name: true },
  });
  const nameById = new Map(names.map((n) => [n.id, n.name]));

  const rows: PaymentRow[] = [
    ...payouts.map((p) => ({
      id: p.id,
      kind: "Payout" as const,
      advanceId: p.advanceId,
      amount: p.advance.amount,
      currency: p.advance.currency,
      provider: p.provider,
      reference: p.reference,
      status: p.status,
      error: p.error,
      createdAt: p.createdAt,
      tripId: p.advance.trip.id,
      destinationCity: p.advance.trip.destinationCity,
      travellerName: nameById.get(p.advance.requesterId) ?? "Unknown",
    })),
    ...reimbursements.map((r) => ({
      id: r.id,
      kind: "Reimbursement" as const,
      advanceId: null,
      amount: r.amount,
      currency: r.currency,
      provider: r.provider,
      reference: r.reference,
      status: r.status,
      error: r.error,
      createdAt: r.createdAt,
      tripId: r.report.trip.id,
      destinationCity: r.report.trip.destinationCity,
      travellerName: r.report.requester.name,
    })),
  ];

  return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export type PaymentsKpis = {
  paidThisMonth: number;
  failedCount: number;
  pendingAdvances: number;
  avgLatencyDays: number;
};

export async function paymentsKpis(orgId: string): Promise<PaymentsKpis> {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [payouts, reimbursements, pendingAdvances] = await Promise.all([
    db.payout.findMany({
      where: { advance: { trip: { orgId } }, status: { in: ["SENT", "MANUAL"] }, createdAt: { gte: monthStart } },
      include: { advance: { select: { amount: true, currency: true } } },
    }),
    db.reimbursement.findMany({
      where: { report: { orgId }, status: { in: ["SENT", "MANUAL"] }, createdAt: { gte: monthStart } },
    }),
    db.advance.count({ where: { trip: { orgId }, status: "APPROVED" } }),
  ]);
  const settleRows = [...payouts, ...reimbursements];
  const paidThisMonth = settleRows.reduce((s, r) => s + ("amount" in r ? r.amount : r.advance.amount), 0);
  let failedCount = 0;
  try {
    await db.$transaction(async (tx) => {
      const [pf, rf] = await Promise.all([
        tx.payout.count({ where: { advance: { trip: { orgId } }, status: "FAILED" } }),
        tx.reimbursement.count({ where: { report: { orgId }, status: "FAILED" } }),
      ]);
      failedCount = pf + rf;
    });
  } catch { /* raw tx best-effort */ }
  // Payout/Reimbursement rows don't carry a resolution timestamp, so latency
  // is reported as 0 until the webhook writes SENT times.
  return { paidThisMonth, failedCount, pendingAdvances, avgLatencyDays: 0 };
}
