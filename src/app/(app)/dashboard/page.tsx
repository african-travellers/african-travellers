import Link from "next/link";
import { AlertTriangle, Plane } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { convert } from "@/lib/fx";
import { money, dateRange, dateShort } from "@/lib/format";
import { countryName } from "@/lib/countries";
import {
  Card,
  PageHeader,
  StatCard,
  StatusBadge,
  EmptyState,
} from "@/components/ui";

export default async function DashboardPage() {
  const user = await requireUser();
  const base = user.org.baseCurrency;

  const [trips, expenses, pendingCount] = await Promise.all([
    db.trip.findMany({
      where: { orgId: user.orgId },
      include: { requester: true },
      orderBy: { createdAt: "desc" },
    }),
    db.expense.findMany({
      where: { trip: { orgId: user.orgId } },
    }),
    db.trip.count({
      where: { orgId: user.orgId, status: "PENDING_APPROVAL" },
    }),
  ]);

  const totalSpend = expenses.reduce(
    (sum, e) => sum + convert(e.amount, e.currency, base),
    0
  );

  const now = new Date();
  const upcoming = trips.filter(
    (t) => t.status === "APPROVED" && t.startDate > now
  );
  const travellingNow = trips.filter(
    (t) => t.status === "APPROVED" && t.startDate <= now && t.endDate >= now
  );

  // Duty of care: passports lapsing within 6 months (many countries require
  // 6 months' validity on entry).
  const sixMonthsOut = new Date(now);
  sixMonthsOut.setMonth(sixMonthsOut.getMonth() + 6);
  const expiringPassports = await db.user.findMany({
    where: {
      orgId: user.orgId,
      isActive: true,
      passportExpiry: { not: null, lte: sixMonthsOut },
    },
    orderBy: { passportExpiry: "asc" },
    take: 5,
  });

  // Spend by month (last 6 months)
  const months: { label: string; total: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const total = expenses
      .filter((e) => e.createdAt >= d && e.createdAt < next)
      .reduce((sum, e) => sum + convert(e.amount, e.currency, base), 0);
    months.push({
      label: d.toLocaleDateString("en-GB", { month: "short" }),
      total,
    });
  }
  const maxMonth = Math.max(...months.map((m) => m.total), 1);

  // Spend by department (via each expense owner's department)
  const deptUsers = await db.user.findMany({
    where: { orgId: user.orgId },
    select: { id: true, department: { select: { name: true, monthlyBudget: true } } },
  });
  const deptOf = new Map(deptUsers.map((u) => [u.id, u.department]));
  const deptSpend = new Map<string, { total: number; budget: number | null }>();
  for (const e of expenses) {
    const dept = deptOf.get(e.userId);
    const key = dept?.name ?? "Unassigned";
    const entry = deptSpend.get(key) ?? { total: 0, budget: dept?.monthlyBudget ?? null };
    entry.total += convert(e.amount, e.currency, base);
    deptSpend.set(key, entry);
  }
  const deptRows = [...deptSpend.entries()].sort((a, b) => b[1].total - a[1].total);

  // Top routes
  const routeCounts = new Map<string, number>();
  for (const t of trips) {
    const key = `${t.originCity} → ${t.destinationCity}`;
    routeCounts.set(key, (routeCounts.get(key) ?? 0) + 1);
  }
  const topRoutes = [...routeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.name.split(" ")[0]}`}
        subtitle={`${user.org.name} · travel overview`}
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Total spend"
          value={money(totalSpend, base)}
          sub="all logged expenses"
        />
        <StatCard
          label="Trips"
          value={String(trips.length)}
          sub={(() => {
            const awaiting = trips.filter(
              (t) => t.status === "COMPLETED" && !t.reconciledAt
            ).length;
            return awaiting > 0
              ? `${awaiting} awaiting reconciliation`
              : `${trips.filter((t) => t.status === "COMPLETED").length} completed`;
          })()}
        />
        <StatCard
          label="Pending approvals"
          value={String(pendingCount)}
          sub={pendingCount > 0 ? "needs attention" : "all clear"}
        />
        <StatCard
          label="Upcoming trips"
          value={String(upcoming.length)}
          sub="approved & ahead"
        />
      </div>

      {(travellingNow.length > 0 || expiringPassports.length > 0) && (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          {travellingNow.length > 0 && (
            <Card>
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-700">
                <Plane className="h-4 w-4 text-brand-600" aria-hidden="true" />
                Travelling now
              </h2>
              <ul className="space-y-2.5">
                {travellingNow.slice(0, 5).map((t) => (
                  <li key={t.id} className="text-sm">
                    <Link
                      href={`/trips/${t.id}`}
                      className="flex items-center justify-between gap-3 hover:text-brand-700"
                    >
                      <span>
                        <span className="font-medium">{t.requester.name}</span>{" "}
                        <span className="text-stone-500">
                          in {t.destinationCity}, {countryName(t.destinationCountry)}
                        </span>
                      </span>
                      <span className="text-xs text-stone-400">
                        returns {dateShort(t.endDate)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {expiringPassports.length > 0 && (
            <Card>
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-700">
                <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                Passports expiring within 6 months
              </h2>
              <ul className="space-y-2.5">
                {expiringPassports.map((m) => {
                  const expired = m.passportExpiry! < now;
                  return (
                    <li
                      key={m.id}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="font-medium">{m.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          expired
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {expired ? "expired" : "expires"}{" "}
                        {dateShort(m.passportExpiry!)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-stone-400">
                Many countries require 6 months&apos; passport validity on entry.
              </p>
            </Card>
          )}
        </div>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-stone-700">
            Spend by month ({base})
          </h2>
          <div className="flex h-36 items-end gap-2">
            {months.map((m) => (
              <div key={m.label} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-full rounded-t bg-brand-500/80"
                  style={{
                    height: `${Math.max((m.total / maxMonth) * 100, 2)}%`,
                  }}
                  title={money(m.total, base)}
                />
                <span className="text-xs text-stone-400">{m.label}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-stone-700">
            Spend by department
          </h2>
          {deptRows.length === 0 ? (
            <p className="text-sm text-stone-400">No expenses yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {deptRows.slice(0, 5).map(([name, d]) => (
                <li key={name} className="text-sm">
                  <div className="flex items-center justify-between">
                    <span>{name}</span>
                    <span className="font-medium">{money(d.total, base)}</span>
                  </div>
                  {d.budget && (
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <div
                        className={`h-full rounded-full ${d.total > d.budget ? "bg-red-500" : "bg-brand-500"}`}
                        style={{ width: `${Math.min((d.total / d.budget) * 100, 100)}%` }}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-stone-700">Top routes</h2>
          {topRoutes.length === 0 ? (
            <p className="text-sm text-stone-400">No trips yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {topRoutes.map(([route, count]) => (
                <li key={route} className="flex items-center justify-between text-sm">
                  <span>{route}</span>
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">
                    {count} trip{count > 1 ? "s" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-700">Recent trips</h2>
          <Link
            href="/trips"
            className="text-sm font-medium text-brand-600 hover:underline"
          >
            View all
          </Link>
        </div>
        {trips.length === 0 ? (
          <EmptyState
            title="No trips yet"
            hint="Create the first trip request to get started."
          />
        ) : (
          <ul className="divide-y divide-stone-100">
            {trips.slice(0, 6).map((t) => (
              <li key={t.id}>
                <Link
                  href={`/trips/${t.id}`}
                  className="flex items-center justify-between gap-4 py-3 hover:bg-stone-50"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {t.originCity} → {t.destinationCity},{" "}
                      {countryName(t.destinationCountry)}
                    </p>
                    <p className="text-xs text-stone-500">
                      {t.requester.name} · {dateRange(t.startDate, t.endDate)}
                    </p>
                  </div>
                  <StatusBadge status={t.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
