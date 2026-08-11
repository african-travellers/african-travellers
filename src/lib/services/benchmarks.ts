// Route/cost benchmarks derived from the org's own trips (no external feeds).
// Pure core computes corridor aggregates from plain rows; the async wrapper
// loads trips + ACCOMMODATION expenses and delegates.
import { db } from "@/lib/db";
import { convert } from "@/lib/fx";

export type CorridorInput = {
  originCity: string;
  originCountry: string;
  destinationCity: string;
  destinationCountry: string;
  estTotalInBase: number;
  startDate: Date;
  endDate: Date;
  createdAt: Date;
  autoApproved: boolean;
  status: string;
};

export type CorridorHotelExpense = {
  tripRouteKey: string;
  amountInBase: number;
  nights: number;
};

export type CorridorBenchmark = {
  routeKey: string; // `${origin} → ${destination}` (lowercase)
  origin: string;
  destination: string;
  trips: number;
  avgEstCost: number | null; // base currency
  avgDurationDays: number | null;
  medianHotelRate: number | null; // base per night
  typicalLeadDays: number | null; // approval-to-start gap (within-policy trips)
};

export function corridorKey(origin: string, destination: string): string {
  return `${origin.trim().toLowerCase()} → ${destination.trim().toLowerCase()}`;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

/** Pure corridor aggregates from plain trip rows + hotel expenses. */
export function computeCorridorBenchmarks(
  trips: CorridorInput[],
  hotelExpenses: CorridorHotelExpense[] = []
): CorridorBenchmark[] {
  const groups = new Map<
    string,
    {
      trip: CorridorInput;
      estCosts: number[];
      durations: number[];
      leadDays: number[];
      hotelRates: number[];
    }
  >();

  for (const t of trips) {
    const key = corridorKey(t.originCity, t.destinationCity);
    let g = groups.get(key);
    if (!g) {
      g = {
        trip: t,
        estCosts: [],
        durations: [],
        leadDays: [],
        hotelRates: [],
      };
      groups.set(key, g);
    }
    g.estCosts.push(t.estTotalInBase);
    g.durations.push(
      Math.max(
        1,
        Math.round(
          (t.endDate.getTime() - t.startDate.getTime()) / (1000 * 60 * 60 * 24)
        )
      )
    );
    // "Within policy": auto-approved (zero flags) trips only; the approval-to-
    // start gap is a proxy for how far ahead bookings comfortably happen.
    if (t.autoApproved && t.status !== "REJECTED") {
      g.leadDays.push(
        Math.max(
          0,
          (t.startDate.getTime() - t.createdAt.getTime()) / (1000 * 60 * 60 * 24)
        )
      );
    }
  }

  // Fold per-trip hotel rates into their corridor group.
  for (const h of hotelExpenses) {
    const g = [...groups.values()].find(
      (x) => corridorKey(x.trip.originCity, x.trip.destinationCity) === h.tripRouteKey
    );
    if (!g || h.nights <= 0) continue;
    g.hotelRates.push(h.amountInBase / h.nights);
  }

  return [...groups.entries()]
    .map(([key, g]) => ({
      routeKey: key,
      origin: g.trip.originCity,
      destination: g.trip.destinationCity,
      trips: g.estCosts.length,
      avgEstCost: avg(g.estCosts) === null ? null : Math.round(avg(g.estCosts)!),
      avgDurationDays:
        avg(g.durations) === null ? null : Math.round(avg(g.durations)! * 10) / 10,
      medianHotelRate:
        median(g.hotelRates) === null ? null : Math.round(median(g.hotelRates)!),
      typicalLeadDays:
        avg(g.leadDays) === null ? null : Math.round(avg(g.leadDays)!),
    }))
    .sort((a, b) => b.trips - a.trips || b.avgEstCost! - a.avgEstCost!);
}

/** DB wrapper: all corridor benchmarks for an org. */
export async function corridorBenchmarks(orgId: string): Promise<CorridorBenchmark[]> {
  const org = await db.organization.findUnique({ where: { id: orgId } });
  const base = org?.baseCurrency ?? "USD";

  const [trips, hotelExpenses] = await Promise.all([
    db.trip.findMany({
      where: { orgId },
      select: {
        originCity: true,
        originCountry: true,
        destinationCity: true,
        destinationCountry: true,
        estFlightCost: true,
        estHotelCost: true,
        estGroundCost: true,
        currency: true,
        startDate: true,
        endDate: true,
        createdAt: true,
        autoApproved: true,
        status: true,
      },
    }),
    db.expense.findMany({
      where: { category: "ACCOMMODATION", trip: { orgId } },
      select: {
        amount: true,
        currency: true,
        trip: {
          select: {
            originCity: true,
            destinationCity: true,
            startDate: true,
            endDate: true,
          },
        },
      },
    }),
  ]);

  const tripRows: CorridorInput[] = trips.map((t) => ({
    originCity: t.originCity,
    originCountry: t.originCountry,
    destinationCity: t.destinationCity,
    destinationCountry: t.destinationCountry,
    estTotalInBase: convert(
      t.estFlightCost + t.estHotelCost + t.estGroundCost,
      t.currency,
      base
    ),
    startDate: t.startDate,
    endDate: t.endDate,
    createdAt: t.createdAt,
    autoApproved: t.autoApproved,
    status: t.status,
  }));

  const hotelRows: CorridorHotelExpense[] = hotelExpenses.map((e) => {
    const nights = Math.max(
      1,
      Math.round(
        (e.trip.endDate.getTime() - e.trip.startDate.getTime()) /
          (1000 * 60 * 60 * 24)
      )
    );
    return {
      tripRouteKey: corridorKey(e.trip.originCity, e.trip.destinationCity),
      amountInBase: convert(e.amount, e.currency, base),
      nights,
    };
  });

  return computeCorridorBenchmarks(tripRows, hotelRows);
}

/** Convenience: a single corridor's benchmark (null if no data). */
export async function corridorBenchmark(
  orgId: string,
  origin: string,
  destination: string
): Promise<CorridorBenchmark | null> {
  const key = corridorKey(origin, destination);
  const all = await corridorBenchmarks(orgId);
  return all.find((c) => c.routeKey === key) ?? null;
}

/** Corridors whose median hotel rate persistently exceeds the policy cap. */
export async function hotelCapReviewCandidates(
  orgId: string,
  maxHotelPerNight: number
): Promise<CorridorBenchmark[]> {
  const all = await corridorBenchmarks(orgId);
  return all.filter((c) => c.medianHotelRate !== null && c.medianHotelRate > maxHotelPerNight);
}