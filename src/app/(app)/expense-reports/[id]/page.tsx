import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { money, dateShort } from "@/lib/format";
import { countryName } from "@/lib/countries";
import {
  Card,
  PageHeader,
  StatusBadge,
  btnPrimary,
  btnSecondary,
  inputCls,
} from "@/components/ui";
import {
  decideReport,
  reimburseReport,
  setReportLine,
  submitReport,
} from "@/lib/actions/expense-reports";
import { reportByIdForUser } from "@/lib/services/expense-reports";
import { convert } from "@/lib/fx";
import { tripNights } from "@/lib/policy";

export const dynamic = "force-dynamic";

export default async function ExpenseReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();

  const report = await reportByIdForUser(user, id);
  if (!report) notFound();

  const base = report.currency || user.org.baseCurrency;
  const nights = tripNights(report.trip.startDate, report.trip.endDate);
  const isOwner = report.requesterId === user.id;
  const isFinance = ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);
  const canApprove = ["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role);

  // Expenses on this trip not yet attached to this (or any) report, for the DRAFT editor.
  const available =
    report.status === "DRAFT"
      ? await db.expense.findMany({
          where: { tripId: report.tripId, reportId: null },
          orderBy: { createdAt: "desc" },
        })
      : [];

  const flags = report.policyFlags ? report.policyFlags.split("\n") : [];
  const canEdit = report.status === "DRAFT" && (isOwner || isFinance);
  const canSubmit = report.status === "DRAFT" && canEdit;
  const canDecide = report.status === "SUBMITTED" && canApprove && !isOwner;
  const canReimburse = report.status === "APPROVED" && isFinance;

  return (
    <>
      <PageHeader
        title={`Expense report · ${report.trip.originCity} → ${report.trip.destinationCity}`}
        subtitle={`${isOwner ? "Your" : report.requester.name + "'s"} report for ${countryName(report.trip.destinationCountry)} · ${report.expenses.length} line(s)`}
        action={
          <div className="flex items-center gap-3">
            {canSubmit && (
              <form action={submitReport}>
                <input type="hidden" name="reportId" value={report.id} />
                <button type="submit" className={btnPrimary}>
                  Submit for approval
                </button>
              </form>
            )}
            {canReimburse && (
              <form action={reimburseReport}>
                <input type="hidden" name="reportId" value={report.id} />
                <button type="submit" className={btnPrimary}>
                  {report.balance >= 0
                    ? `Reimburse ${money(Math.abs(report.balance), base)}`
                    : `Settle (owed ${money(Math.abs(report.balance), base)})`}
                </button>
              </form>
            )}
            <StatusBadge status={report.status} />
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-700">Lines</h2>
            {report.expenses.length === 0 && available.length === 0 ? (
              <p className="text-sm text-stone-400">
                No expenses on this trip yet — log them from the trip page.
              </p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {report.expenses.map((e) => (
                  <li
                    key={e.id}
                    className="flex items-center justify-between gap-4 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium">{e.category.replaceAll("_", " ")}</p>
                      {e.note && <p className="text-xs text-stone-500">{e.note}</p>}
                      <div className="mt-0.5 flex gap-3 text-xs text-stone-400">
                        {!e.receiptPath && <span>no receipt</span>}
                        {!e.note && <span>no note</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <p className="font-medium">{money(e.amount, e.currency)}</p>
                        {e.currency !== base && (
                          <p className="text-xs text-stone-400">
                            ≈{" "}
                            {money(
                              e.convertedAmount ?? convert(e.amount, e.currency, base),
                              base
                            )}
                          </p>
                        )}
                      </div>
                      {canEdit && (
                        <form action={setReportLine}>
                          <input type="hidden" name="reportId" value={report.id} />
                          <input type="hidden" name="expenseId" value={e.id} />
                          <button
                            type="submit"
                            name="include"
                            value="0"
                            className="text-xs font-medium text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {available.length > 0 && (
              <div className="mt-4 border-t border-stone-100 pt-4">
                <p className="mb-2 text-sm font-medium text-stone-500">
                  Add an unallocated expense from this trip:
                </p>
                <ul className="divide-y divide-stone-100">
                  {available.map((e) => (
                    <li
                      key={e.id}
                      className="flex items-center justify-between gap-4 py-2 text-sm"
                    >
                      <span>
                        {e.category.replaceAll("_", " ")} · {money(e.amount, e.currency)}
                        {e.note ? ` · ${e.note}` : ""}
                      </span>
                      <form action={setReportLine}>
                        <input type="hidden" name="reportId" value={report.id} />
                        <input type="hidden" name="expenseId" value={e.id} />
                        <button
                          type="submit"
                          name="include"
                          value="1"
                          className="text-xs font-medium text-brand-600 hover:underline"
                        >
                          Add
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          {flags.length > 0 && (
            <div className="rounded-lg bg-amber-50 px-3 py-2">
              <p className="text-sm font-medium text-amber-800">Policy / receipt flags</p>
              <ul className="mt-1 list-disc pl-5 text-sm text-amber-700">
                {flags.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
          )}

          {canDecide && (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-stone-700">
                Approval decision
              </h2>
              <form action={decideReport} className="space-y-3">
                <input type="hidden" name="reportId" value={report.id} />
                <textarea
                  name="comment"
                  rows={2}
                  placeholder="Optional comment"
                  className={inputCls}
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    name="decision"
                    value="APPROVED"
                    className={`${btnPrimary} flex-1 !bg-emerald-600 hover:!bg-emerald-700`}
                  >
                    Approve
                  </button>
                  <button
                    type="submit"
                    name="decision"
                    value="REJECTED"
                    className={`${btnSecondary} flex-1 !text-red-600`}
                  >
                    Reject
                  </button>
                </div>
              </form>
            </Card>
          )}

          {report.decisionNote && (
            <p className="text-sm text-stone-500">
              Decision note: “{report.decisionNote}” ·{" "}
              {report.decidedAt ? dateShort(report.decidedAt) : ""}
            </p>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-700">
              Settlement ({base})
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-stone-500">Spend (lines)</dt>
                <dd className="font-medium">{money(report.totalAmount, base)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-500">Per diem entitlement</dt>
                <dd className="font-medium">{money(report.perDiemEntitlement, base)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-500">Advances paid</dt>
                <dd className="font-medium">{money(report.advancesPaid, base)}</dd>
              </div>
              <div className="flex justify-between border-t border-stone-100 pt-2">
                <dt className={report.balance >= 0 ? "text-stone-500" : "text-stone-500"}>
                  {report.balance >= 0 ? "Owed to traveller" : "Employee owes"}
                </dt>
                <dd
                  className={`font-semibold ${report.balance >= 0 ? "text-emerald-600" : "text-red-600"}`}
                >
                  {money(Math.abs(report.balance), base)}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-stone-400">
              Per diem: {nights} night(s) · {report.trip.destinationCity} (Tier{" "}
              {report.trip.destinationTier}). Figures frozen at submission.
            </p>
          </Card>

          <Link href={`/trips/${report.tripId}`} className={`${btnSecondary} w-full`}>
            View trip
          </Link>

          {report.reimbursements.length > 0 && (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-stone-700">
                Reimbursement history
              </h2>
              <ul className="space-y-2">
                {report.reimbursements.map((r) => (
                  <li key={r.id} className="flex items-center justify-between text-sm">
                    <span className="font-mono text-xs text-stone-500">
                      {r.provider}
                      {r.reference ? ` · ${r.reference.slice(0, 28)}` : ""}
                      <span className="text-stone-400"> · {dateShort(r.createdAt)}</span>
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        {
                          SENT: "bg-emerald-100 text-emerald-800",
                          MANUAL: "bg-sky-100 text-sky-800",
                          FAILED: "bg-red-100 text-red-700",
                          PENDING: "bg-amber-100 text-amber-800",
                        }[r.status] ?? "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {r.status}
                    </span>
                  </li>
                ))}
              </ul>
              {report.reimbursements.some((r) => r.error) && (
                <p className="mt-2 text-xs text-red-600">
                  {report.reimbursements.find((r) => r.error)?.error}
                </p>
              )}
            </Card>
          )}

          {report.reimbursedAt && (
            <p className="text-xs text-stone-500">
              Reimbursed {dateShort(report.reimbursedAt)}
              {report.reimbursementReference
                ? ` · ref ${report.reimbursementReference}`
                : ""}
            </p>
          )}
        </div>
      </div>
    </>
  );
}