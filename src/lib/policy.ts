import type { TravelPolicy } from "@prisma/client";
import { convert } from "./fx";

export type AllocInput = {
  userId: string;
  allocatedFlight?: number;
  allocatedHotel?: number;
  allocatedGround?: number;
};

export type TripCostInput = {
  currency: string;
  estFlightCost: number;
  estHotelCost: number;
  estGroundCost: number;
  startDate: Date;
  endDate: Date;
  attendees?: AllocInput[];
};

export type PolicyResult = {
  autoApproved: boolean;
  flags: string[];
  totalInBase: number;
};

/**
 * Evaluate a trip request against the org travel policy.
 * Policy amounts are in the org base currency; trip costs are converted before comparison.
 *
 * Group trips: `attendees` lists extra travellers with their allocated cost
 * buckets. The requester is assumed to take the unallocated remainder of each
 * bucket, so the group total equals the trip's estimated costs. Per-attendee
 * flags only apply to attendee allocations in excess of the requester's
 * remainder.
 * Auto-approval requires zero flags AND the group total under the threshold.
 */
export function evaluatePolicy(
  policy: TravelPolicy,
  baseCurrency: string,
  trip: TripCostInput
): PolicyResult {
  const flags: string[] = [];

  const flight = convert(trip.estFlightCost, trip.currency, baseCurrency);
  const hotel = convert(trip.estHotelCost, trip.currency, baseCurrency);
  const ground = convert(trip.estGroundCost, trip.currency, baseCurrency);
  const total = flight + hotel + ground;

  const nights = Math.max(
    1,
    Math.round(
      (trip.endDate.getTime() - trip.startDate.getTime()) / (1000 * 60 * 60 * 24)
    )
  );

  if (flight > policy.maxFlightCost) {
    flags.push(
      `Flight cost ${Math.round(flight)} ${baseCurrency} exceeds cap of ${policy.maxFlightCost} ${baseCurrency}`
    );
  }

  const hotelPerNight = hotel / nights;
  if (hotelPerNight > policy.maxHotelPerNight) {
    flags.push(
      `Hotel ${Math.round(hotelPerNight)} ${baseCurrency}/night exceeds cap of ${policy.maxHotelPerNight} ${baseCurrency}/night`
    );
  }

  const daysAhead = Math.floor(
    (trip.startDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );
  if (daysAhead < policy.minAdvanceDays) {
    flags.push(
      `Booked ${Math.max(daysAhead, 0)} day(s) in advance — policy requires ${policy.minAdvanceDays}`
    );
  }

  // Per-attendee caps: each extra attendee's allocated bucket in base.
  for (const a of trip.attendees ?? []) {
    const aFlight = convert(a.allocatedFlight ?? 0, trip.currency, baseCurrency);
    const aHotel = convert(a.allocatedHotel ?? 0, trip.currency, baseCurrency);
    if (aHotel > policy.maxHotelPerNight) {
      flags.push(
        `Attendee allocation: hotel ${Math.round(aHotel)} ${baseCurrency} exceeds cap of ${policy.maxHotelPerNight} ${baseCurrency}`
      );
    }
    if (aFlight > policy.maxFlightCost) {
      flags.push(
        `Attendee allocation: flight ${Math.round(aFlight)} ${baseCurrency} exceeds cap of ${policy.maxFlightCost} ${baseCurrency}`
      );
    }
  }

  const underThreshold = total <= policy.autoApproveThreshold;
  if (!underThreshold) {
    flags.push(
      `Total ${Math.round(total)} ${baseCurrency} exceeds auto-approve threshold of ${policy.autoApproveThreshold} ${baseCurrency}`
    );
  }

  return {
    autoApproved: flags.length === 0,
    flags,
    totalInBase: total,
  };
}

export function tripNights(startDate: Date, endDate: Date): number {
  return Math.max(
    1,
    Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))
  );
}
