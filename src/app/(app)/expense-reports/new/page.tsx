import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { dateRange } from "@/lib/format";
import { PageHeader, Card, EmptyState, btnPrimary } from "@/components/ui";
import { createReport } from "@/lib/actions/expense-reports";

export const dynamic = "force-dynamic";

export default async function NewExpenseReportPage() {
  const user = await requireUser();
  const isManager = ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);

  // Trips eligible for a report: approved or completed, without an existing
  // non-draft report (draft reports are reusable and link back to them).
  const withReport = await db.expenseReport.findMany({
    where: { orgId: user.orgId, status: { not: "DRAFT" } },
    select: { tripId: true },
  });
  const usedTrips = new Set(withReport.map((r) => r.tripId));

  const trips = await db.trip.findMany({
    where: {
      orgId: user.orgId,
      ...(!isManager ? { requesterId: user.id } : {}),
      status: { in: ["APPROVED", "COMPLETED"] },
      ...(usedTrips.size > 0 ? { id: { notIn: [...usedTrips] } } : {}),
    },
    include: { requester: true, expenses: { select: { id: true } } },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <>
      <PageHeader
        title="New expense report"
        subtitle="Pick a trip to bundle its expenses and submit for approval."
        action={
          <Link href="/expense-reports" className={btnPrimary}>
            Back to reports
          </Link>
        }
      />

      {trips.length === 0 ? (
        <EmptyState
          title="No eligible trips"
          hint="Approved or completed trips with unsubmitted expenses can be turned into reports."
        />
      ) : (
        <div className="grid gap-4">
          {trips.map((t) => (
            <form key={t.id} action={createReport}>
              <input type="hidden" name="tripId" value={t.id} />
              <Card className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-medium">
                    {t.originCity} → {t.destinationCity}
                  </p>
                  <p className="mt-0.5 text-sm text-stone-500">
                    {dateRange(t.startDate, t.endDate)} · {t.expenses.length} expense(s)
                    {isManager && t.requesterId !== user.id
                      ? ` · ${t.requester.name}`
                      : ""}
                  </p>
                </div>
                <button type="submit" className={btnPrimary}>
                  Start report
                </button>
              </Card>
            </form>
          ))}
        </div>
      )}
    </>
  );
}