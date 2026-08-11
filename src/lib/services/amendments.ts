// Trip amendment workflow: propose a change to an approved trip, walk it
// through the approval chain, and apply it.
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "./audit";
import { notify } from "./notifications";
import { evaluatePolicy } from "@/lib/policy";
import { ServiceError, attendeeUserIds } from "./trips";

export const AMENDMENT_FIELDS = ["DATES", "DESTINATION", "COSTS", "OTHER"] as const;
export type AmendmentField = (typeof AMENDMENT_FIELDS)[number];

export type AmendmentPatchInput = {
  startDate: Date;
  endDate: Date;
  destinationCity: string;
  destinationCountry: string;
  estFlightCost: number;
  estHotelCost: number;
  estGroundCost: number;
};

/**
 * Pure mapping from an amendment to the Trip fields it changes.
 * Extracted so the mapping is unit-testable without a DB.
 */
export function applyAmendmentPatch(
  trip: AmendmentPatchInput,
  field: string,
  newValue: string
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  switch (field) {
    case "DATES": {
      // newValue format "YYYY-MM-DD|YYYY-MM-DD"
      const [start, end] = newValue.split("|");
      if (start && end) {
        data.startDate = new Date(start);
        data.endDate = new Date(end);
      }
      break;
    }
    case "DESTINATION": {
      // newValue format "City|Country"
      const [city, country] = newValue.split("|");
      if (city && country) {
        data.destinationCity = city.trim();
        data.destinationCountry = country.trim().toUpperCase();
        data.advisoryAckAt = null; // force re-acknowledgement on new destination
      }
      break;
    }
    case "COSTS": {
      // newValue format "flight|hotel|ground"; empty legs keep current value.
      const [f, h, g] = newValue.split("|").map((x) => (x === "" ? NaN : Number(x)));
      data.estFlightCost = Number.isFinite(f) ? f : trip.estFlightCost;
      data.estHotelCost = Number.isFinite(h) ? h : trip.estHotelCost;
      data.estGroundCost = Number.isFinite(g) ? g : trip.estGroundCost;
      break;
    }
    default:
      return {};
  }
  return data;
}

export async function proposeAmendment(
  user: User,
  tripId: string,
  field: AmendmentField,
  newValue: string,
  reason: string,
  oldValue: string
) {
  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId },
    include: { attendees: { select: { userId: true } } },
  });
  if (!trip) throw new ServiceError("Trip not found.");
  if (trip.status !== "APPROVED") {
    throw new ServiceError("Amendments can only be proposed on approved trips.");
  }
  if (
    trip.requesterId !== user.id &&
    trip.attendees.some((a) => a.userId === user.id) === false &&
    !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
  ) {
    throw new ServiceError(
      "Only the traveller team or an admin can propose an amendment."
    );
  }
  if (!field || !newValue.trim() || !reason.trim()) {
    throw new ServiceError("Amendment field, new value and reason are required.");
  }

  const amendment = await db.tripAmendment.create({
    data: {
      tripId,
      requestedById: user.id,
      field,
      oldValue,
      newValue: newValue.trim(),
      reason: reason.trim(),
    },
  });

  const approvers = await db.user.findMany({
    where: {
      orgId: user.orgId,
      role: { in: ["ADMIN", "TRAVEL_MANAGER", "APPROVER"] },
      isActive: true,
      id: { not: user.id },
    },
    select: { id: true },
  });
  await notify(
    user.orgId,
    approvers.map((a) => a.id),
    "AMENDMENT_PENDING",
    `${user.name} proposed an amendment (${field}: ${oldValue} → ${newValue}) on trip to ${trip.destinationCity}.`,
    tripId
  );

  audit(
    user.orgId,
    { id: user.id, name: user.name },
    "TRIP_AMENDMENT_PENDING",
    `${field}: ${oldValue} → ${newValue} on ${trip.originCity} → ${trip.destinationCity}`
  );

  return amendment;
}

export async function decideAmendment(
  user: User,
  amendmentId: string,
  decision: "APPROVED" | "REJECTED"
) {
  if (!["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role)) {
    throw new ServiceError("Not authorized to decide amendments.");
  }
  const amendment = await db.tripAmendment.findFirst({
    where: {
      id: amendmentId,
      status: "PENDING",
      trip: { orgId: user.orgId },
    },
    include: {
      trip: { include: { attendees: { select: { userId: true } } } },
    },
  });
  if (!amendment) throw new ServiceError("Amendment not found or already decided.");
  if (amendment.requestedById === user.id) {
    throw new ServiceError("You can't decide your own amendment.");
  }

  await db.tripAmendment.update({
    where: { id: amendmentId },
    data: { status: decision, decidedById: user.id, decidedAt: new Date() },
  });

  const notifyIds = attendeeUserIds(amendment.trip);

  if (decision === "REJECTED") {
    await notify(
      user.orgId,
      notifyIds,
      "AMENDMENT_DECIDED",
      `The ${amendment.field} amendment on your trip to ${amendment.trip.destinationCity} was rejected.`,
      amendment.tripId
    );
    audit(
      user.orgId,
      { id: user.id, name: user.name },
      "TRIP_AMENDMENT_REJECTED",
      `${amendment.field}: ${amendment.oldValue} → ${amendment.newValue}`
    );
    return amendment;
  }

  // APPLY the amendment.
  await applyAmendment(amendment.trip, amendment);

  await notify(
    user.orgId,
    notifyIds,
    "AMENDMENT_DECIDED",
    `The ${amendment.field} amendment on your trip to ${amendment.trip.destinationCity} was approved and applied.`,
    amendment.tripId
  );
  audit(
    user.orgId,
    { id: user.id, name: user.name },
    "TRIP_AMENDED",
    `Applied ${amendment.field}: ${amendment.oldValue} → ${amendment.newValue} on ${amendment.trip.originCity} → ${amendment.trip.destinationCity}`
  );

  return amendment;
}

async function applyAmendment(
  trip: AmendmentPatchInput & { id: string; orgId: string },
  amendment: { field: string; newValue: string }
) {
  const data = applyAmendmentPatch(trip, amendment.field, amendment.newValue);
  if (Object.keys(data).length === 0) return;

  await db.trip.update({ where: { id: trip.id }, data });

  // Destination / cost amendments re-run the policy evaluation so the
  // trip's flags and auto-approve state reflect the new itinerary.
  if (amendment.field === "DESTINATION" || amendment.field === "COSTS") {
    const current = await db.trip.findUniqueOrThrow({
      where: { id: trip.id },
      include: {
        attendees: {
          select: {
            userId: true,
            allocatedFlight: true,
            allocatedHotel: true,
            allocatedGround: true,
          },
        },
      },
    });
    const org = await db.organization.findUniqueOrThrow({
      where: { id: trip.orgId },
    });
    const policy = await db.travelPolicy.findUnique({
      where: { orgId: trip.orgId },
    });
    if (policy) {
      const result = evaluatePolicy(policy, org.baseCurrency, {
        currency: current.currency,
        estFlightCost: current.estFlightCost,
        estHotelCost: current.estHotelCost,
        estGroundCost: current.estGroundCost,
        startDate: current.startDate,
        endDate: current.endDate,
        attendees: current.attendees.map((a) => ({
          userId: a.userId,
          allocatedFlight: a.allocatedFlight ?? 0,
          allocatedHotel: a.allocatedHotel ?? 0,
          allocatedGround: a.allocatedGround ?? 0,
        })),
      });
      const advisory = await db.travelAdvisory.findUnique({
        where: { country: current.destinationCountry },
      });
      const restricted =
        (policy.blockHighRiskDestinations ?? false) &&
        advisory !== null &&
        ["ORANGE", "RED"].includes(advisory.level);
      const flags = [...result.flags];
      if (restricted) {
        flags.push(
          `Destination advisory is ${advisory?.level} — requires manual approval and traveller acknowledgement.`
        );
      }
      await db.trip.update({
        where: { id: trip.id },
        data: {
          policyFlags: flags.join("\n"),
          autoApproved: result.autoApproved && !restricted,
        },
      });
    }
  }

  // Destination changes (or dates) regenerate the check-in schedule.
  if (amendment.field === "DATES" || amendment.field === "DESTINATION") {
    const policy = await db.travelPolicy.findUnique({
      where: { orgId: trip.orgId },
    });
    const intervalDays = policy?.checkInIntervalDays ?? 1;
    const trip2 = await db.trip.findUniqueOrThrow({
      where: { id: trip.id },
      include: { attendees: { select: { userId: true } } },
    });
    await db.tripCheckIn.deleteMany({ where: { tripId: trip.id } });
    const { generateCheckins } = await import("./duty-of-care");
    await generateCheckins(
      trip.orgId,
      trip.id,
      trip2.attendees.map((a) => a.userId),
      {
        tripId: trip.id,
        startDate: trip2.startDate,
        endDate: trip2.endDate,
        intervalDays,
      }
    );
  }
}