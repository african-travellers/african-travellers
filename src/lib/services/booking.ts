// Flight & hotel search and booking.
//
// Provider seam: searchFlights()/searchHotels() return normalized offers.
// Today they synthesize deterministic MOCK inventory (African carriers,
// realistic-ish fares seeded from the route); swap the internals for
// Duffel/Amadeus (flights) or rate APIs (hotels) without touching callers.
import type { Trip, User } from "@prisma/client";
import { db } from "@/lib/db";
import { convert } from "@/lib/fx";
import { notify } from "./notifications";
import { ServiceError } from "./trips";

export type Offer = {
  reference: string;
  kind: "FLIGHT" | "HOTEL";
  summary: string;
  detail: string;
  amount: number;
  currency: string;
  tags: string[]; // e.g. ["cheapest"], ["direct"], ["in-policy"]
};

const CARRIERS = [
  { code: "KQ", name: "Kenya Airways" },
  { code: "ET", name: "Ethiopian Airlines" },
  { code: "WB", name: "RwandAir" },
  { code: "SA", name: "South African Airways" },
  { code: "AT", name: "Royal Air Maroc" },
];

const HOTELS = [
  "Radisson Blu",
  "Mövenpick",
  "Golden Tulip",
  "Serena Hotel",
  "Park Inn",
];

// Deterministic pseudo-random from a string seed (stable per trip/route).
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function searchFlights(trip: Trip): Offer[] {
  const rand = seeded(`${trip.id}-flights`);
  // Anchor fares near the traveller's estimate when present, else a corridor default.
  const anchor =
    trip.estFlightCost > 0
      ? trip.estFlightCost
      : convert(450, "USD", trip.currency);

  return CARRIERS.slice(0, 4)
    .map((c, i) => {
      const direct = rand() > 0.45;
      const factor = 0.75 + rand() * 0.6;
      const dep = `${String(6 + Math.floor(rand() * 14)).padStart(2, "0")}:${rand() > 0.5 ? "40" : "15"}`;
      const flightNo = `${c.code} ${100 + Math.floor(rand() * 800)}`;
      return {
        reference: `MOCK-F-${trip.id.slice(-6)}-${i}`,
        kind: "FLIGHT" as const,
        summary: `${flightNo} · ${trip.originCity} → ${trip.destinationCity} · dep ${dep} · ${direct ? "direct" : "1 stop"}`,
        detail: c.name,
        amount: Math.round(anchor * factor),
        currency: trip.currency,
        tags: direct ? ["direct"] : [],
      };
    })
    .sort((a, b) => a.amount - b.amount)
    .map((o, i) => (i === 0 ? { ...o, tags: [...o.tags, "cheapest"] } : o));
}

export function searchHotels(trip: Trip, nights: number, maxPerNight: number): Offer[] {
  const rand = seeded(`${trip.id}-hotels`);
  const anchorPerNight =
    trip.estHotelCost > 0
      ? trip.estHotelCost / Math.max(nights, 1)
      : convert(120, "USD", trip.currency);

  return HOTELS.slice(0, 4)
    .map((name, i) => {
      const perNight = Math.round(anchorPerNight * (0.7 + rand() * 0.7));
      const rating = 3 + Math.floor(rand() * 3);
      const inPolicy = perNight <= maxPerNight;
      return {
        reference: `MOCK-H-${trip.id.slice(-6)}-${i}`,
        kind: "HOTEL" as const,
        summary: `${name} ${trip.destinationCity} · ${"★".repeat(rating)} · ${nights} night(s)`,
        detail: `${trip.currency} ${perNight.toLocaleString()}/night`,
        amount: perNight * nights,
        currency: trip.currency,
        tags: inPolicy ? ["in-policy"] : [],
      };
    })
    .sort((a, b) => a.amount - b.amount)
    .map((o, i) => (i === 0 ? { ...o, tags: [...o.tags, "cheapest"] } : o));
}

// Airport code lookup for the Duffel path (extend as routes grow).
const CITY_IATA: Record<string, string> = {
  nairobi: "NBO", lagos: "LOS", johannesburg: "JNB", cairo: "CAI",
  accra: "ACC", kigali: "KGL", "addis ababa": "ADD", dakar: "DKR",
  "dar es salaam": "DAR", kampala: "EBB", casablanca: "CMN", abidjan: "ABJ",
  london: "LHR", dubai: "DXB", "new york": "JFK", mombasa: "MBA",
};

/**
 * Live flight search via Duffel when DUFFEL_API_KEY is set; falls back to the
 * deterministic mock inventory otherwise (or when the route/city is unknown).
 */
export async function searchFlightsLive(trip: Trip): Promise<Offer[]> {
  const key = process.env.DUFFEL_API_KEY;
  const origin = CITY_IATA[trip.originCity.toLowerCase()];
  const destination = CITY_IATA[trip.destinationCity.toLowerCase()];
  if (!key || !origin || !destination) return searchFlights(trip);

  try {
    const res = await fetch("https://api.duffel.com/air/offer_requests", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Duffel-Version": "v2",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: {
          slices: [
            {
              origin,
              destination,
              departure_date: trip.startDate.toISOString().slice(0, 10),
            },
          ],
          passengers: [{ type: "adult" }],
          cabin_class: "economy",
        },
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return searchFlights(trip);
    const data = await res.json();
    const offers = (data.data?.offers ?? []).slice(0, 6);
    if (offers.length === 0) return searchFlights(trip);

    return offers
      .map((o: any) => {
        const slice = o.slices?.[0];
        const segs = slice?.segments ?? [];
        const dep = segs[0]?.departing_at?.slice(11, 16) ?? "";
        return {
          reference: o.id as string,
          kind: "FLIGHT" as const,
          summary: `${segs[0]?.marketing_carrier?.iata_code ?? ""} ${segs[0]?.marketing_carrier_flight_number ?? ""} · ${trip.originCity} → ${trip.destinationCity} · dep ${dep} · ${segs.length === 1 ? "direct" : `${segs.length - 1} stop(s)`}`,
          detail: o.owner?.name ?? "Airline",
          amount: Math.round(Number(o.total_amount)),
          currency: o.total_currency as string,
          tags: segs.length === 1 ? ["direct"] : [],
        };
      })
      .sort((a: Offer, b: Offer) => a.amount - b.amount)
      .map((o: Offer, i: number) =>
        i === 0 ? { ...o, tags: [...o.tags, "cheapest"] } : o
      );
  } catch {
    return searchFlights(trip);
  }
}

/** Book an offer by re-deriving it server-side from its reference (no client-trusted prices). */
export async function bookOffer(
  user: User,
  tripId: string,
  reference: string,
  nights: number,
  maxHotelPerNight: number
) {
  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId },
  });
  if (!trip) throw new ServiceError("Trip not found.");
  if (trip.status !== "APPROVED") {
    throw new ServiceError("Bookings can only be made on approved trips.");
  }
  if (
    trip.requesterId !== user.id &&
    !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
  ) {
    throw new ServiceError("You can only book for your own trips.");
  }

  const offers = [
    ...searchFlights(trip),
    ...searchHotels(trip, nights, maxHotelPerNight),
  ];
  const offer = offers.find((o) => o.reference === reference);
  if (!offer) throw new ServiceError("Offer not found or expired — search again.");

  const existing = await db.booking.findFirst({
    where: { tripId, kind: offer.kind, status: "BOOKED" },
  });
  if (existing) {
    throw new ServiceError(
      `A ${offer.kind.toLowerCase()} is already booked for this trip — cancel it first.`
    );
  }

  const booking = await db.booking.create({
    data: {
      tripId,
      bookedById: user.id,
      kind: offer.kind,
      provider: "MOCK",
      reference: offer.reference,
      summary: `${offer.summary} — ${offer.detail}`,
      amount: offer.amount,
      currency: offer.currency,
    },
  });

  await notify(
    user.orgId,
    [trip.requesterId],
    "TRIP_SUBMITTED",
    `${offer.kind === "FLIGHT" ? "Flight" : "Hotel"} booked for your trip to ${trip.destinationCity}: ${offer.summary}.`,
    trip.id
  );
  return booking;
}

export async function cancelBooking(user: User, bookingId: string) {
  const booking = await db.booking.findFirst({
    where: { id: bookingId, trip: { orgId: user.orgId } },
    include: { trip: true },
  });
  if (!booking) throw new ServiceError("Booking not found.");
  if (
    booking.trip.requesterId !== user.id &&
    !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
  ) {
    throw new ServiceError("Not authorized.");
  }
  return db.booking.update({
    where: { id: bookingId },
    data: { status: "CANCELLED" },
  });
}
