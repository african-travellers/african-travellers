import { redirect } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { listPayments, paymentsKpis } from "@/lib/services/payments";
import {
  issueCardAction,
  cardStatusAction,
  retryPayoutAction,
  retryReimbursementAction,
  markPayoutManualAction,
  markReimbursementManualAction,
  voidPayoutAction,
} from "@/lib/actions/payments";
import { PageHeader, StatCard, Card, StatusBadge } from "@/components/ui";

const STATUS_STYLES: Record<string, string> = {
  SENT: "bg-emerald-100 text-emerald-800",
  MANUAL: "bg-sky-100 text-sky-800",
  FAILED: "bg-red-100 text-red-700",
  PENDING: "bg-amber-100 text-amber-800",
};

function when(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function money(amount: number, currency: string) {
  return `${Math.round(amount).toLocaleString()} ${currency}`;
}

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; provider?: string }>;
}) {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) redirect("/dashboard");
  const sp = await searchParams;

  const [rows, kpis, travellers, cards] = await Promise.all([
    listPayments(user.orgId, { status: sp.status, provider: sp.provider }),
    paymentsKpis(user.orgId),
    db.user.findMany({
      where: { orgId: user.orgId, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.virtualCard.findMany({
      where: { orgId: user.orgId },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Payments"
        subtitle="Advances and reimbursements on live mobile-money rails, with manual fallback."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Paid this month" value={money(kpis.paidThisMonth, user.org.baseCurrency)} />
        <StatCard label="Failed" value={String(kpis.failedCount)} sub="retry from the table below" />
        <StatCard label="Pending advances" value={String(kpis.pendingAdvances)} />
        <StatCard label="Avg settlement" value={kpis.avgLatencyDays > 0 ? `${kpis.avgLatencyDays.toFixed(1)}d` : "—"} sub="based on SENT timestamps" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
        <span className="mr-1 font-medium text-stone-500">Filter:</span>
        {["", "SENT", "MANUAL", "FAILED", "PENDING"].map((s) => (
          <Link
            key={s || "all"}
            href={`/payments${s ? `?status=${s}` : ""}`}
            className={`rounded-full px-3 py-1 font-medium ${
              (sp.status ?? "") === s
                ? "bg-brand-600 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200"
            }`}
          >
            {s || "All"}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <Card>
          <p className="text-sm text-stone-500">
            No payout or reimbursement activity yet. Approving an advance or reimbursing an expense
            report creates an entry here.
          </p>
        </Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-left text-xs tracking-wide text-stone-400 uppercase">
                  <th className="px-5 py-3">Created</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Traveller</th>
                  <th className="px-5 py-3">Trip</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Provider</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-2.5 whitespace-nowrap text-stone-500">{when(r.createdAt)}</td>
                    <td className="px-5 py-2.5">{r.kind}</td>
                    <td className="px-5 py-2.5 font-medium">{r.travellerName}</td>
                    <td className="px-5 py-2.5 text-stone-500">{r.destinationCity}</td>
                    <td className="px-5 py-2.5 whitespace-nowrap">{money(r.amount, r.currency)}</td>
                    <td className="px-5 py-2.5 font-mono text-xs">{r.provider}</td>
                    <td className="px-5 py-2.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[r.status] ?? "bg-stone-100 text-stone-700"}`}>
                        {r.status}
                      </span>
                      {r.error && (
                        <p className="mt-1 max-w-[220px] text-xs text-red-600" title={r.error}>
                          {r.error.slice(0, 60)}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-2.5">
                      {r.status === "FAILED" && (
                        <div className="flex flex-wrap gap-1.5">
                          {r.kind === "Payout" ? (
                            <form action={retryPayoutAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="advanceId" value={r.advanceId ?? ""} />
                              <button className="rounded border border-stone-300 px-2 py-1 text-xs text-stone-600 hover:bg-stone-50">
                                Retry
                              </button>
                            </form>
                          ) : (
                            <form action={retryReimbursementAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <button className="rounded border border-stone-300 px-2 py-1 text-xs text-stone-600 hover:bg-stone-50">
                                Retry
                              </button>
                            </form>
                          )}
                          {r.kind === "Payout" ? (
                            <form action={markPayoutManualAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <button className="rounded border border-sky-200 px-2 py-1 text-xs text-sky-700 hover:bg-sky-50">
                                Mark manual
                              </button>
                            </form>
                          ) : (
                            <form action={markReimbursementManualAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <button className="rounded border border-sky-200 px-2 py-1 text-xs text-sky-700 hover:bg-sky-50">
                                Mark manual
                              </button>
                            </form>
                          )}
                          {r.kind === "Payout" && (
                            <form action={voidPayoutAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <button className="rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50">
                                Void
                              </button>
                            </form>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <h2 className="mt-10 mb-3 text-lg font-semibold">Virtual cards</h2>
      <Card className="!p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs tracking-wide text-stone-400 uppercase">
                <th className="px-5 py-3">Traveller</th>
                <th className="px-5 py-3">Card</th>
                <th className="px-5 py-3">Provider</th>
                <th className="px-5 py-3">Limit</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {cards.map((c) => (
                <tr key={c.id}>
                  <td className="px-5 py-2.5 font-medium">{c.user.name}</td>
                  <td className="px-5 py-2.5 font-mono text-xs">•••• {c.last4 ?? "—"}</td>
                  <td className="px-5 py-2.5 font-mono text-xs">{c.provider}</td>
                  <td className="px-5 py-2.5">{c.spendLimit ? money(c.spendLimit, user.org.baseCurrency) : "—"}</td>
                  <td className="px-5 py-2.5">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-5 py-2.5">
                    {c.status !== "CLOSED" && (
                      <div className="flex flex-wrap gap-1.5">
                        <form action={cardStatusAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="status" value={c.status === "FROZEN" ? "ACTIVE" : "FROZEN"} />
                          <button className="rounded border border-stone-300 px-2 py-1 text-xs text-stone-600 hover:bg-stone-50">
                            {c.status === "FROZEN" ? "Unfreeze" : "Freeze"}
                          </button>
                        </form>
                        <form action={cardStatusAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="status" value="CLOSED" />
                          <button className="rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50">
                            Close
                          </button>
                        </form>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <h3 className="mt-6 mb-2 text-sm font-semibold text-stone-500">Issue a card</h3>
      <Card>
        <form action={issueCardAction} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600">Traveller</label>
            <select name="userId" className="rounded-lg border border-stone-300 px-3 py-2 text-sm">
              {travellers.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600">Spend limit</label>
            <input type="number" name="spendLimit" min={0} step="any" placeholder="e.g. 50000" className="w-36 rounded-lg border border-stone-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600">Expires</label>
            <input type="date" name="expiresAt" className="rounded-lg border border-stone-300 px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
            Issue card
          </button>
        </form>
      </Card>
    </>
  );
}