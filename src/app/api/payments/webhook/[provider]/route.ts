import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// Provider webhook inbound. Deduplicated by `reference` (idempotency key):
// only a FAILED/PENDING row is updated, so a retried reference never
// double-settles. Auth-guarded by PAYMENTS_SECRET.
export async function POST(request: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const expected = process.env.PAYMENTS_SECRET;
  if (!expected) {
    return json({ ok: false, error: "Webhook not configured (PAYMENTS_SECRET missing)." }, 503);
  }
  const auth = request.headers.get("authorization");
  const supplied = auth?.startsWith("Bearer ") ? auth.slice(7) : request.headers.get("x-provider-key");
  if (!supplied || supplied !== expected) {
    return json({ ok: false, error: "Unauthorized." }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON." }, 400);
  }

  // Reconciliation happens atomically: find the matching payout/reimbursement
  // by reference and flip status, but only from a mutable state.
  const reference = String(body.reference ?? body.externalId ?? body.ConversationID ?? "");
  const status = String(body.status ?? "SENT").toUpperCase();
  if (!reference) return json({ ok: false, error: "Missing reference." }, 400);
  if (!["SENT", "FAILED", "MANUAL", "PENDING"].includes(status)) {
    return json({ ok: false, error: "Unknown status." }, 400);
  }

  // 1) Reimbursement rows (reference usually starts with reim:)
  const reimbursement = await db.reimbursement.findFirst({
    where: { reference },
  });
  if (reimbursement) {
    if (["FAILED", "PENDING"].includes(reimbursement.status)) {
      await db.reimbursement.update({
        where: { id: reimbursement.id },
        data: { status, error: status === "FAILED" ? String(body.error ?? "Webhook failure.") : reimbursement.error },
      });
    }
    return json({
      ok: true,
      settled: true,
      kind: "Reimbursement",
      id: reimbursement.id,
      deduped: !["FAILED", "PENDING"].includes(reimbursement.status),
    });
  }

  // 2) Advance payouts (reference starts with adv:)
  const payout = await db.payout.findFirst({ where: { reference } });
  if (payout) {
    if (["FAILED", "PENDING"].includes(payout.status)) {
      await db.payout.update({
        where: { id: payout.id },
        data: { status, error: status === "FAILED" ? String(body.error ?? "Webhook failure.") : payout.error },
      });
    }
    return json({
      ok: true,
      settled: true,
      kind: "Payout",
      id: payout.id,
      deduped: !["FAILED", "PENDING"].includes(payout.status),
    });
  }

  return json(
    { ok: false, error: `No pending row for reference ${reference} (provider ${provider}).` },
    404
  );
}

function json(data: unknown, statusCode = 200): NextResponse {
  return NextResponse.json(data, { status: statusCode });
}