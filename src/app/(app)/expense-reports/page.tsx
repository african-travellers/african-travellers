import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { money, dateShort } from "@/lib/format";
import { PageHeader, Card, EmptyState, StatCard, StatusBadge, btnSecondary } from "@/components/ui";
import { listReportsForUser } from "@/lib/services/expense-reports";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ mine?: string; status?: string }>;

export default async function ExpenseReportsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireUser();
  const { mine, status } = await searchParams;
  const isManager = ["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role);

  const reports = await listReportsForUser(user, {
    mineOnly: mine === "1",
    status: status?.toUpperCase(),
  });

  const openBalance = reports
    .filter((r) => r.status === "APPROVED")
    .reduce((sum, r) => sum + Math.max(0, r.balance), 0);
  const totalReimbursed = reports
    .filter((r) => r.status === "REIMBURSED")
    .reduce((sum, r) => sum + Math.max(0, r.balance), 0);
  const submitted = reports.filter((r) => r.status === "SUBMITTED").length;

  return (
    <>
      <PageHeader
        title="Expense reports"
        subtitle={
          mine === "1"
            ? "Your submitted and pending reports"
            : isManager
              ? "All expense reports across the organization"
              : "Your expense reports"
        }
        action={
          <Link href="/expense-reports/new" className={btnSecondary}>
            New report
          </Link>
        }
      />

      {isManager && (
        <div className="mb-6 grid grid-cols-3 gap-4">
          <StatCard label="Awaiting approval" value={String(submitted)} />
          <StatCard label="Approved, to reimburse" value={money(openBalance, user.org.baseCurrency)} />
          <StatCard label="Total reimbursed" value={money(totalReimbursed, user.org.baseCurrency)} />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link
          href="/expense-reports"
          className={`rounded-full px-3 py-1 font-medium ${!status ? "bg-brand-50 text-brand-700" : "text-stone-500 hover:bg-stone-100"}`}
        >
          All
        </Link>
        <Link
          href="/expense-reports?status=SUBMITTED"
          className={`rounded-full px-3 py-1 font-medium ${status === "SUBMITTED" ? "bg-brand-50 text-brand-700" : "text-stone-500 hover:bg-stone-100"}`}
        >
          Pending
        </Link>
        <Link
          href="/expense-reports?status=APPROVED"
          className={`rounded-full px-3 py-1 font-medium ${status === "APPROVED" ? "bg-brand-50 text-brand-700" : "text-stone-500 hover:bg-stone-100"}`}
        >
          Approved
        </Link>
        <Link
          href="/expense-reports?status=REIMBURSED"
          className={`rounded-full px-3 py-1 font-medium ${status === "REIMBURSED" ? "bg-brand-50 text-brand-700" : "text-stone-500 hover:bg-stone-100"}`}
        >
          Reimbursed
        </Link>
        <span className="ml-auto">
          <Link
            href={mine === "1" ? "/expense-reports" : "/expense-reports?mine=1"}
            className={`rounded-full px-3 py-1 font-medium ${mine === "1" ? "bg-brand-50 text-brand-700" : "text-stone-500 hover:bg-stone-100"}`}
          >
            {mine === "1" ? "View all" : "My reports"}
          </Link>
        </span>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          title="No expense reports yet"
          hint="Bundle a trip's expenses into a report from its trip page, then submit for approval."
        />
      ) : (
        <Card className="!p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase">
                <th className="px-5 py-3 font-medium">Trip</th>
                {isManager && <th className="px-5 py-3 font-medium">Traveller</th>}
                <th className="px-5 py-3 font-medium">Lines</th>
                <th className="px-5 py-3 text-right font-medium">Amount ({user.org.baseCurrency})</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50">
                  <td className="px-5 py-3">
                    <Link
                      href={`/expense-reports/${r.id}`}
                      className="font-medium text-brand-700 hover:underline"
                    >
                      {r.trip.originCity} → {r.trip.destinationCity}
                    </Link>
                  </td>
                  {isManager && <td className="px-5 py-3">{r.requester.name}</td>}
                  <td className="px-5 py-3 text-stone-500">{r._count?.expenses ?? 0}</td>
                  <td className="px-5 py-3 text-right font-medium">
                    {money(r.totalAmount, r.currency || user.org.baseCurrency)}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-5 py-3 text-stone-500">{dateShort(r.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}