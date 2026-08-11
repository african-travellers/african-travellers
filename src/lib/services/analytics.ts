// Compliance, spend-category and budget analytics, computed in the org base
// currency. Pure core functions take plain rows so they can be unit-tested
// without a database; the async wrappers load the org data and delegate.
import { db } from "@/lib/db";
import { convert } from "@/lib/fx";

export const FLAG_KINDS = [
  "THRESHOLD",
  "FLIGHT_CAP",
  "HOTEL_CAP",
  "ADVANCE",
  "ATTENDEE",
] as const;
export type FlagKind = (typeof FLAG_KINDS)[number];

/** Normalise a policy flag line to a coarse kind for grouping. */
export function classifyFlag(flag: string): FlagKind {
  if (/auto-approve threshold/i.test(flag)) return "THRESHOLD";
  if (/Flight cost/i.test(flag)) return "FLIGHT_CAP";
  if (/Hotel/i.test(flag)) return "HOTEL_CAP";
  if (/in advance/i.test(flag)) return "ADVANCE";
  if (/Attendee/i.test(flag)) return "ATTENDEE";
  return "THRESHOLD";
}

export function flagKindLabel(kind: FlagKind): string {
  return {
    THRESHOLD: "Threshold exceed",
    FLIGHT_CAP: "Flight cap",
    HOTEL_CAP: "Hotel cap",
    ADVANCE: "Advance-booking violation",
    ATTENDEE: "Attendee allocation",
  }[kind];
}

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Last `n` month keys, oldest first (used to align trend series). */
export function trailingMonths(n = 6, now = new Date()): string[] {
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    keys.push(
      monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1))
    );
  }
  return keys;
}

export type TripRow = {
  id: string;
  purpose: string;
  destinationCity: string;
  destinationCountry: string;
  requesterName: string;
  departmentName: string | null;
  policyFlags: string;
  estTotalInBase: number;
  createdAt: Date;
  status: string;
};

export type ComplianceOverview = {
  windowStart: string;
  totalTrips: number;
  compliantTrips: number;
  complianceRate: number;
  byDepartment: { name: string; total: number; compliant: number; rate: number }[];
  byTraveller: { name: string; total: number; compliant: number; rate: number }[];
  outOfPolicySpend: number;
  byFlagKind: { kind: FlagKind; label: string; trips: number; spend: number }[];
  flaggedTrips: {
    id: string;
    purpose: string;
    destination: string;
    requesterName: string;
    estTotalInBase: number;
    flags: string[];
  }[];
};

/** Pure compliance overview from plain trip rows (6-month window metadata). */
export function computeComplianceOverview(
  trips: TripRow[],
  now = new Date()
): ComplianceOverview {
  const windowStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const inWindow = trips.filter((t) => t.createdAt >= windowStart);

  const compliant = inWindow.filter((t) => t.policyFlags.trim() === "");
  const rate = inWindow.length
    ? Math.round((compliant.length / inWindow.length) * 1000) / 10
    : 100;

  const byDept = new Map<
    string,
    { total: number; compliant: number }
  >();
  const byTraveller = new Map<
    string,
    { total: number; compliant: number }
  >();
  for (const t of inWindow) {
    const dept = t.departmentName ?? "Unassigned";
    const d = byDept.get(dept) ?? { total: 0, compliant: 0 };
    d.total++;
    if (t.policyFlags.trim() === "") d.compliant++;
    byDept.set(dept, d);

    const tr = byTraveller.get(t.requesterName) ?? { total: 0, compliant: 0 };
    tr.total++;
    if (t.policyFlags.trim() === "") tr.compliant++;
    byTraveller.set(t.requesterName, tr);
  }

  const kindTotals = new Map<
    FlagKind,
    { trips: Set<string>; spend: number }
  >();
  let outOfPolicySpend = 0;
  const flaggedTrips: ComplianceOverview["flaggedTrips"] = [];

  for (const t of inWindow) {
    const flags = t.policyFlags.split("\n").map((f) => f.trim()).filter(Boolean);
    if (flags.length === 0) continue;

    outOfPolicySpend += t.estTotalInBase;
    for (const f of flags) {
      const kind = classifyFlag(f);
      const entry = kindTotals.get(kind) ?? { trips: new Set<string>(), spend: 0 };
      entry.trips.add(t.id);
      entry.spend += t.estTotalInBase;
      kindTotals.set(kind, entry);
    }
    flaggedTrips.push({
      id: t.id,
      purpose: t.purpose,
      destination: `${t.destinationCity}, ${t.destinationCountry}`,
      requesterName: t.requesterName,
      estTotalInBase: Math.round(t.estTotalInBase),
      flags,
    });
  }

  return {
    windowStart: windowStart.toISOString().slice(0, 10),
    totalTrips: inWindow.length,
    compliantTrips: compliant.length,
    complianceRate: rate,
    byDepartment: [...byDept.entries()]
      .map(([name, v]) => ({
        name,
        total: v.total,
        compliant: v.compliant,
        rate: v.total ? (v.compliant / v.total) * 100 : 100,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    byTraveller: [...byTraveller.entries()]
      .map(([name, v]) => ({
        name,
        total: v.total,
        compliant: v.compliant,
        rate: v.total ? (v.compliant / v.total) * 100 : 100,
      }))
      .sort((a, b) => b.total - a.total),
    outOfPolicySpend: Math.round(outOfPolicySpend),
    byFlagKind: FLAG_KINDS.map((kind) => {
      const entry = kindTotals.get(kind);
      return {
        kind,
        label: flagKindLabel(kind),
        trips: entry ? entry.trips.size : 0,
        spend: entry ? Math.round(entry.spend) : 0,
      };
    }),
    flaggedTrips,
  };
}

export type ExpenseRow = {
  category: string;
  amountInBase: number;
  createdAt: Date;
};

/** Roll an expense category into a coarse spend bucket (flight/hotel/ground/per-diem/other). */
export function spendBucket(category: string): string {
  const c = category.toUpperCase();
  if (c === "FLIGHT") return "flight";
  if (c === "ACCOMMODATION") return "accommodation";
  if (c === "GROUND_TRANSPORT") return "ground";
  if (c === "MEALS") return "per-diem";
  return "other";
}

export type SpendBucketRow = {
  bucket: string;
  total: number;
  trend: { month: string; amount: number }[];
};

/** Pure per-bucket spend + monthly trend from plain expense rows. */
export function computeSpendByCategory(
  expenses: ExpenseRow[],
  nMonths = 6,
  now = new Date()
): SpendBucketRow[] {
  const months = trailingMonths(nMonths, now);
  const totals = new Map<string, { total: number; byMonth: Map<string, number> }>();

  for (const e of expenses) {
    const bucket = spendBucket(e.category);
    const entry = totals.get(bucket) ?? { total: 0, byMonth: new Map() };
    entry.total += e.amountInBase;
    const key = monthKey(e.createdAt);
    entry.byMonth.set(key, (entry.byMonth.get(key) ?? 0) + e.amountInBase);
    totals.set(bucket, entry);
  }

  return [...totals.entries()]
    .map(([bucket, v]) => ({
      bucket,
      total: Math.round(v.total),
      trend: months.map((m) => ({ month: m, amount: Math.round(v.byMonth.get(m) ?? 0) })),
    }))
    .sort((a, b) => b.total - a.total);
}

export type DeptRow = {
  name: string;
  budget: number | null;
  spend: number;
};

/** Pure department budget utilisation from dept spends vs monthly budget. */
export function computeDepartmentBudgetUtilisation(depts: DeptRow[]): {
  rows: (DeptRow & { utilisation: number | null; overBudget: boolean })[];
  totalBudget: number;
  totalSpend: number;
} {
  const rows = depts.map((d) => {
    const utilisation =
      d.budget !== null && d.budget > 0 ? (d.spend / d.budget) * 100 : null;
    return {
      ...d,
      utilisation,
      overBudget: utilisation !== null && utilisation > 100,
    };
  });
  return {
    rows,
    totalBudget: depts.reduce((s, d) => s + (d.budget ?? 0), 0),
    totalSpend: depts.reduce((s, d) => s + d.spend, 0),
  };
}

/** DB wrapper: compliance + out-of-policy spend for an org (6-month window). */
export async function complianceOverview(orgId: string) {
  const org = await db.organization.findUnique({ where: { id: orgId } });
  const base = org?.baseCurrency ?? "USD";
  const now = new Date();

  const trips = await db.trip.findMany({
    where: { orgId, createdAt: { gte: new Date(now.getFullYear(), now.getMonth() - 5, 1) } },
    include: { requester: { include: { department: true } } },
  });

  return computeComplianceOverview(
    trips.map((t) => ({
      id: t.id,
      purpose: t.purpose,
      destinationCity: t.destinationCity,
      destinationCountry: t.destinationCountry,
      requesterName: t.requester.name,
      departmentName: t.requester.department?.name ?? null,
      policyFlags: t.policyFlags,
      estTotalInBase: convert(
        t.estFlightCost + t.estHotelCost + t.estGroundCost,
        t.currency,
        base
      ),
      createdAt: t.createdAt,
      status: t.status,
    })),
    now
  );
}

/** DB wrapper: spend by bucket + trend for an org. */
export async function spendByCategory(
  orgId: string,
  rangeMonths = 6
): Promise<SpendBucketRow[]> {
  const org = await db.organization.findUnique({ where: { id: orgId } });
  const base = org?.baseCurrency ?? "USD";
  const now = new Date();

  const expenses = await db.expense.findMany({
    where: {
      trip: { orgId },
      createdAt: { gte: new Date(now.getFullYear(), now.getMonth() - (rangeMonths - 1), 1) },
    },
    select: { category: true, amount: true, currency: true, createdAt: true },
  });

  return computeSpendByCategory(
    expenses.map((e) => ({
      category: e.category,
      amountInBase: convert(e.amount, e.currency, base),
      createdAt: e.createdAt,
    })),
    rangeMonths,
    now
  );
}

/** DB wrapper: department budgets vs actual spend (last 30 days). */
export async function departmentBudgetUtilisation(orgId: string) {
  const org = await db.organization.findUnique({ where: { id: orgId } });
  const base = org?.baseCurrency ?? "USD";
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [depts, expenses] = await Promise.all([
    db.department.findMany({
      where: { orgId },
      select: { name: true, monthlyBudget: true, users: { select: { id: true } } },
    }),
    db.expense.findMany({
      where: {
        trip: { orgId },
        createdAt: { gte: start },
      },
      select: { userId: true, amount: true, currency: true },
    }),
  ]);

  const userDept = new Map<string, string>();
  for (const d of depts) for (const u of d.users) userDept.set(u.id, d.name);

  const deptSpend = new Map<string, number>();
  for (const e of expenses) {
    const name = userDept.get(e.userId);
    if (!name) continue;
    deptSpend.set(name, (deptSpend.get(name) ?? 0) + convert(e.amount, e.currency, base));
  }

  return computeDepartmentBudgetUtilisation(
    depts.map((d) => ({
      name: d.name,
      budget: d.monthlyBudget,
      spend: Math.round(deptSpend.get(d.name) ?? 0),
    }))
  );
}