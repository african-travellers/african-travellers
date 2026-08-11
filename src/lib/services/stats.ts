// Dashboard aggregates, computed in the org base currency.
import { db } from "@/lib/db";
import { convert } from "@/lib/fx";
import { readScope } from "./scope";

export async function dashboardStats(
  orgId: string,
  includeSubOrgs = false
) {
  const [scope, org] = await Promise.all([
    readScope(orgId, includeSubOrgs),
    db.organization.findUnique({ where: { id: orgId } }),
  ]);
  const base = org?.baseCurrency ?? "USD";
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const scopeFilter = { orgId: { in: scope } };

  const [expenses, trips, recentTrips, recentExpenses] = await Promise.all([
    db.expense.findMany({
      where: { trip: { orgId: { in: scope } } },
      select: { amount: true, currency: true, createdAt: true },
    }),
    db.trip.findMany({
      where: scopeFilter,
      select: {
        status: true,
        startDate: true,
        endDate: true,
        originCity: true,
        destinationCity: true,
      },
    }),
    db.trip.findMany({
      where: scopeFilter,
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.expense.findMany({
      where: { trip: { orgId: { in: scope } } },
      include: { trip: true, user: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const inBase = (amount: number, currency: string) =>
    convert(amount, currency, base);

  let totalSpend = 0;
  let spendThisMonth = 0;
  let spendLastMonth = 0;
  const trend = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    trend.set(d.toLocaleString("en", { month: "short" }), 0);
  }
  for (const e of expenses) {
    const v = inBase(e.amount, e.currency);
    totalSpend += v;
    if (e.createdAt >= startOfMonth) spendThisMonth += v;
    else if (e.createdAt >= startOfLastMonth) spendLastMonth += v;
    if (e.createdAt >= sixMonthsAgo) {
      const key = e.createdAt.toLocaleString("en", { month: "short" });
      if (trend.has(key)) trend.set(key, (trend.get(key) ?? 0) + v);
    }
  }

  const tripsByStatus: Record<string, number> = {};
  const routeCounts = new Map<string, number>();
  let upcomingTrips = 0;
  let travellingNow = 0;
  for (const t of trips) {
    tripsByStatus[t.status] = (tripsByStatus[t.status] ?? 0) + 1;
    const route = `${t.originCity} → ${t.destinationCity}`;
    routeCounts.set(route, (routeCounts.get(route) ?? 0) + 1);
    if (t.status === "APPROVED" && t.startDate > now) upcomingTrips++;
    if (t.status === "APPROVED" && t.startDate <= now && t.endDate >= now) {
      travellingNow++;
    }
  }

  const topRoutes = [...routeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([route, count]) => ({ route, count }));

  return {
    baseCurrency: base,
    scope: scope.length > 1 ? scope : null,
    totalSpend: Math.round(totalSpend),
    spendThisMonth: Math.round(spendThisMonth),
    spendLastMonth: Math.round(spendLastMonth),
    tripsByStatus,
    topRoutes,
    pendingApprovals: tripsByStatus["PENDING_APPROVAL"] ?? 0,
    upcomingTrips,
    travellingNow,
    spendTrend: [...trend.entries()].map(([month, amount]) => ({
      month,
      amount: Math.round(amount),
    })),
    recentTrips: recentTrips.map((t) => ({
      id: t.id,
      purpose: t.purpose,
      destinationCity: t.destinationCity,
      destinationCountry: t.destinationCountry,
      startDate: t.startDate.toISOString(),
      status: t.status,
      estTotalCost: t.estFlightCost + t.estHotelCost + t.estGroundCost,
      currency: t.currency,
    })),
    recentExpenses: recentExpenses.map((e) => ({
      id: e.id,
      tripId: e.tripId,
      tripPurpose: e.trip.purpose,
      userName: e.user.name,
      category: e.category,
      amount: e.amount,
      currency: e.currency,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}
