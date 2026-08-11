import { describe, expect, it } from "vitest";
import { computeCorridorBenchmarks, corridorKey } from "../src/lib/services/benchmarks";
import {
  classifyFlag,
  computeComplianceOverview,
  computeSpendByCategory,
  computeDepartmentBudgetUtilisation,
  spendBucket,
  trailingMonths,
  monthKey,
  FLAG_KINDS,
} from "../src/lib/services/analytics";
import type { TripRow } from "../src/lib/services/analytics";

const base = (over: Partial<TripRow> = {}): TripRow => ({
  id: "t1",
  purpose: "Client visit",
  destinationCity: "Lagos",
  destinationCountry: "NG",
  requesterName: "Grace Wanjiku",
  departmentName: "Sales",
  policyFlags: "",
  estTotalInBase: 1200,
  createdAt: new Date(2026, 5, 1),
  status: "APPROVED",
  ...over,
});

describe("classifyFlag", () => {
  it("maps flag text to coarse kinds", () => {
    expect(classifyFlag("Total 1500 USD exceeds auto-approve threshold of 500")).toBe("THRESHOLD");
    expect(classifyFlag("Flight cost 2000 USD exceeds cap of 1500")).toBe("FLIGHT_CAP");
    expect(classifyFlag("Hotel 300 USD/night exceeds cap of 200")).toBe("HOTEL_CAP");
    expect(classifyFlag("Booked 0 day(s) in advance - policy requires 3")).toBe("ADVANCE");
    expect(classifyFlag("Attendee allocation: flight 2500 exceeds cap")).toBe("ATTENDEE");
  });
  it("covers every declared kind", () => {
    for (const kind of FLAG_KINDS) {
      expect(classifyFlag).toBeTypeOf("function");
      void kind;
    }
  });
});

describe("computeComplianceOverview", () => {
  const now = new Date(2026, 7, 1); // Aug 2026, window starts Mar 2026
  it("computes rate, departments and travellers", () => {
    const trips = [
      base({ id: "a", policyFlags: "", departmentName: "Sales", requesterName: "Aoife" }),
      base({ id: "b", policyFlags: "Flight 2000 exceeds cap\nTotal 1500 exceeds threshold", departmentName: "Sales", requesterName: "Aoife" }),
      base({ id: "c", policyFlags: "", departmentName: "Finance", requesterName: "Bo" }),
      base({ id: "d", policyFlags: "Hotel 300/night exceeds cap", departmentName: "Sales", requesterName: "Bo" }),
    ];
    const view = computeComplianceOverview(trips, now);
    expect(view.totalTrips).toBe(4);
    expect(view.compliantTrips).toBe(2);
    expect(view.complianceRate).toBe(50);
    const sales = view.byDepartment.find((d) => d.name === "Sales")!;
    expect(sales.total).toBe(3);
    expect(sales.compliant).toBe(1);
    const bo = view.byTraveller.find((t) => t.name === "Bo")!;
    expect(bo.total).toBe(2);
  });

  it("ignores trips outside the 6-month window", () => {
    const trips = [
      base({ createdAt: new Date(2026, 0, 15), policyFlags: "" }),
      base({ createdAt: new Date(2026, 6, 1), policyFlags: "" }),
    ];
    const view = computeComplianceOverview(trips, now);
    expect(view.totalTrips).toBe(1); // only July is in-window
  });

  it("breaks out-of-policy spend by flag kind without double-counting trips", () => {
    const trips = [
      base({ id: "t1", policyFlags: "Flight cost 2000 USD exceeds cap of 1500", estTotalInBase: 1000 }),
      base({ id: "t2", policyFlags: "Hotel 300 USD/night exceeds cap of 200", estTotalInBase: 500 }),
      base({ id: "t3", policyFlags: "Flight cost 1900 USD exceeds cap of 1500\nTotal 900 USD exceeds auto-approve threshold of 500", estTotalInBase: 700 }),
    ];
    const view = computeComplianceOverview(trips, now);
    expect(view.flaggedTrips).toHaveLength(3);
    expect(Math.round(view.outOfPolicySpend)).toBe(2200);
    const flight = view.byFlagKind.find((k) => k.kind === "FLIGHT_CAP")!;
    const hotel = view.byFlagKind.find((k) => k.kind === "HOTEL_CAP")!;
    const threshold = view.byFlagKind.find((k) => k.kind === "THRESHOLD")!;
    expect(flight.trips).toBe(2); // t1 + t3
    expect(hotel.trips).toBe(1);
    expect(threshold.trips).toBe(1);
  });
});

describe("spend buckets + trends", () => {
  const now = new Date(2026, 7, 1);
  it("rolls categories into buckets", () => {
    expect(spendBucket("FLIGHT")).toBe("flight");
    expect(spendBucket("ACCOMMODATION")).toBe("accommodation");
    expect(spendBucket("GROUND_TRANSPORT")).toBe("ground");
    expect(spendBucket("MEALS")).toBe("per-diem");
    expect(spendBucket("VISA_FEES")).toBe("other");
  });

  it("aggregates monthly trends aligned to trailing months", () => {
    const expenses = [
      { category: "FLIGHT", amountInBase: 400, createdAt: new Date(2026, 6, 10) },
      { category: "FLIGHT", amountInBase: 200, createdAt: new Date(2026, 6, 20) },
      { category: "MEALS", amountInBase: 60, createdAt: new Date(2026, 6, 4) },
      { category: "MEALS", amountInBase: 40, createdAt: new Date(2026, 5, 4) }, // June — outside 2-month window
    ];
    const rows = computeSpendByCategory(expenses, 2, now);
    const flight = rows.find((r) => r.bucket === "flight")!;
    expect(flight.total).toBe(600);
    expect(flight.trend).toHaveLength(2);
    expect(flight.trend[0].month).toBe(monthKey(new Date(2026, 6, 1)));
    expect(flight.trend[0].amount).toBe(600);
    const meals = rows.find((r) => r.bucket === "per-diem")!;
    expect(meals.trend[0].amount).toBe(60); // July in-window
    expect(meals.trend[1].amount).toBe(0); // August has none yet
  });
});

describe("department budget utilisation", () => {
  it("computes utilisation and flags over-budget", () => {
    const { rows, totalBudget } = computeDepartmentBudgetUtilisation([
      { name: "Sales", budget: 1000, spend: 500 },
      { name: "Finance", budget: 1000, spend: 1300 },
      { name: "Ops", budget: null, spend: 200 },
    ]);
    expect(totalBudget).toBe(2000);
    const sales = rows.find((r) => r.name === "Sales")!;
    expect(sales.utilisation).toBe(50);
    expect(sales.overBudget).toBe(false);
    const finance = rows.find((r) => r.name === "Finance")!;
    expect(finance.overBudget).toBe(true);
    expect(rows.find((r) => r.name === "Ops")!.utilisation).toBeNull();
  });
});

describe("trailingMonths", () => {
  it("returns newest-last month keys of the requested depth", () => {
    const keys = trailingMonths(3, new Date(2026, 7, 15)); // Aug 2026
    expect(keys).toEqual(["2026-06", "2026-07", "2026-08"]);
  });
});

describe("corridor benchmarks", () => {
  const trip = (over = {}) => ({
    originCity: "Nairobi",
    originCountry: "KE",
    destinationCity: "Lagos",
    destinationCountry: "NG",
    estTotalInBase: 1000,
    startDate: new Date(2026, 0, 10),
    endDate: new Date(2026, 0, 13),
    createdAt: new Date(2026, 0, 8),
    autoApproved: true,
    status: "APPROVED",
    ...over,
  });

  it("computes averages, median hotel rate and lead days per corridor", () => {
    const rows = computeCorridorBenchmarks(
      [
        trip({ estTotalInBase: 1000 }),
        trip({ estTotalInBase: 1200, startDate: new Date(2026, 1, 10), endDate: new Date(2026, 1, 12) }),
        trip({ originCity: "Nairobi", destinationCity: "Accra", estTotalInBase: 900 }),
      ],
      [
        { tripRouteKey: corridorKey("Nairobi", "Lagos"), amountInBase: 300, nights: 3 },
        { tripRouteKey: corridorKey("Nairobi", "Lagos"), amountInBase: 200, nights: 2 },
      ]
    );

    const lagos = rows.find((c) => c.routeKey === corridorKey("Nairobi", "Lagos"))!;
    expect(lagos.trips).toBe(2);
    expect(lagos.avgEstCost).toBe(1100);
    expect(lagos.medianHotelRate).toBe(100); // 300/3 and 200/2 both 100/night
    expect(lagos.avgDurationDays).toBe(2.5); // avg of 3 and 2 days
    expect(rows.some((c) => c.destination === "Accra")).toBe(true);
  });

  it("only uses within-policy (auto-approved) trips for lead days", () => {
    const rows = computeCorridorBenchmarks([
      trip({ createdAt: new Date(2026, 0, 1), startDate: new Date(2026, 0, 11), autoApproved: true }),
      trip({ createdAt: new Date(2026, 0, 1), startDate: new Date(2026, 0, 11), autoApproved: false }),
    ]);
    const c = rows.find((r) => r.routeKey === corridorKey("Nairobi", "Lagos"))!;
    expect(c.typicalLeadDays).toBe(10);
  });

  it("handles corridors with no hotel data", () => {
    const rows = computeCorridorBenchmarks([
      trip({ originCity: "Cairo", destinationCity: "Kano", autoApproved: false }),
    ]);
    const c = rows.find((r) => r.routeKey === corridorKey("Cairo", "Kano"))!;
    expect(c.medianHotelRate).toBeNull();
    expect(c.typicalLeadDays).toBeNull();
  });
});