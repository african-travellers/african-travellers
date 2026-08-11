import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { PageHeader, Card, StatCard, EmptyState } from "@/components/ui";
import { money } from "@/lib/format";
import {
  complianceOverview,
  spendByCategory,
  departmentBudgetUtilisation,
} from "@/lib/services/analytics";
import { corridorBenchmarks, hotelCapReviewCandidates } from "@/lib/services/benchmarks";
import { db } from "@/lib/db";
import { AnalyticsClient } from "./AnalyticsClient";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    redirect("/dashboard");
  }
  const base = user.org.baseCurrency;

  const [compliance, spend, budgets, benchmarks, policy] = await Promise.all([
    complianceOverview(user.orgId),
    spendByCategory(user.orgId, 6),
    departmentBudgetUtilisation(user.orgId),
    corridorBenchmarks(user.orgId),
    db.travelPolicy.findUnique({ where: { orgId: user.orgId } }),
  ]);

  const capReview = policy
    ? await hotelCapReviewCandidates(user.orgId, policy.maxHotelPerNight)
    : [];

  const totalSpend = spend.reduce((s, b) => s + b.total, 0);

  return (
    <>
      <PageHeader
        title="Analytics"
        subtitle={`Decision-grade insight for ${user.org.name} · all figures in ${base} (base currency)`}
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Compliance rate"
          value={`${compliance.complianceRate.toFixed(1)}%`}
          sub={`${compliance.compliantTrips}/${compliance.totalTrips} compliant trips (6 mo)`}
        />
        <StatCard
          label="Out-of-policy spend"
          value={money(compliance.outOfPolicySpend, base)}
          sub={`${compliance.flaggedTrips.length} flagged trips`}
        />
        <StatCard
          label="Spend (6 months)"
          value={money(totalSpend, base)}
          sub="logged expenses"
        />
        <StatCard
          label="Budget utilisation"
          value={
            budgets.totalBudget > 0
              ? `${Math.round((budgets.totalSpend / budgets.totalBudget) * 100)}%`
              : "—"
          }
          sub={budgets.rows.filter((r) => r.overBudget).length + " dept(s) over budget"}
        />
      </div>

      <AnalyticsClient
        base={base}
        compliance={compliance}
        spend={spend}
        budgets={budgets}
        benchmarks={benchmarks}
      />

      {capReview.length > 0 && (
        <Card className="mt-6 border-amber-200 bg-amber-50">
          <h2 className="mb-2 text-sm font-semibold text-amber-800">
            Consider reviewing hotel caps
          </h2>
          <p className="mb-3 text-sm text-amber-700">
            Median hotel rates on these corridors exceed the policy cap of{" "}
            {money(policy!.maxHotelPerNight, base)}/night:
          </p>
          <ul className="space-y-1 text-sm text-amber-800">
            {capReview.map((c) => (
              <li key={c.routeKey}>
                {c.origin} → {c.destination}: median{" "}
                {money(c.medianHotelRate!, base)}/night over {c.trips}{" "}
                trip(s) — cap is {money(policy!.maxHotelPerNight, base)}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {compliance.flaggedTrips.length === 0 && spend.length === 0 && (
        <EmptyState
          title="Not enough data yet"
          hint="Once trips are approved and expenses logged, analytics will render here."
        />
      )}
    </>
  );
}