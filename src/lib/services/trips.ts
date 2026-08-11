// Trip business logic shared by Server Actions (web UI) and API routes (desktop).
import type { Organization, Trip, TripAttendee, User } from "@prisma/client";
import { db } from "@/lib/db";
import { evaluatePolicy } from "@/lib/policy";
import { audit } from "./audit";
import { notify } from "./notifications";
import { generateCheckins } from "./duty-of-care";
import { mayDecideStage, resolveManagerChain, submissionApproverIds } from "./routing";

export type CreateTripInput = {
  purpose: string;
  originCity: string;
  originCountry: string;
  destinationCity: string;
  destinationCountry: string;
  destinationTier: number;
  startDate: Date;
  endDate: Date;
  currency: string;
  estFlightCost: number;
  estHotelCost: number;
  estGroundCost: number;
  emergencyContact?: string | null;
  // Additional travellers beyond the requester; allocations are in trip.currency.
  attendees?: {
    userId: string;
    departmentId?: string | null;
    allocatedFlight?: number;
    allocatedHotel?: number;
    allocatedGround?: number;
  }[];
};

export class ServiceError extends Error {}

/** Generate the check-in schedule for a freshly-approved trip. */
export async function generateTripCheckins(
  orgId: string,
  trip: {
    id: string;
    startDate: Date;
    endDate: Date;
    requesterId: string;
    attendees?: { userId: string }[];
  }
) {
  const policy = await db.travelPolicy.findUnique({ where: { orgId } });
  const intervalDays = policy?.checkInIntervalDays ?? 1;
  const userIds = attendeeUserIds(trip);
  await generateCheckins(
    orgId,
    trip.id,
    userIds,
    { tripId: trip.id, startDate: trip.startDate, endDate: trip.endDate, intervalDays }
  );
}

/** All user ids on a trip: the requester plus any extra attendees. */
export function attendeeUserIds(
  trip: { requesterId: string; attendees?: { userId: string }[] }
): string[] {
  return [
    trip.requesterId,
    ...(trip.attendees ?? []).map((a) => a.userId).filter((id) => id !== trip.requesterId),
  ];
}

export function validateTripInput(input: CreateTripInput) {
  if (!input.purpose || !input.originCity || !input.destinationCity) {
    throw new ServiceError("Purpose, origin and destination are required.");
  }
  if (isNaN(input.startDate.getTime()) || isNaN(input.endDate.getTime())) {
    throw new ServiceError("Valid travel dates are required.");
  }
  if (input.endDate < input.startDate) {
    throw new ServiceError("End date must be after the start date.");
  }
  if (
    [input.estFlightCost, input.estHotelCost, input.estGroundCost].some(
      (n) => isNaN(n) || n < 0
    )
  ) {
    throw new ServiceError("Costs must be non-negative numbers.");
  }
  if (input.attendees && input.attendees.length > 0) {
    const ids = input.attendees.map((a) => a.userId);
    if (new Set(ids).size !== ids.length) {
      throw new ServiceError("Each attendee can only be added once.");
    }
  }
}

// Subtotal of an attendee's shared allocation bucket (requester + extra attendees).
export function attendeeSums(
  extra: { allocatedFlight?: number; allocatedHotel?: number; allocatedGround?: number }[]
) {
  return extra.reduce(
    (acc, a) => ({
      flight: acc.flight + (a.allocatedFlight ?? 0),
      hotel: acc.hotel + (a.allocatedHotel ?? 0),
      ground: acc.ground + (a.allocatedGround ?? 0),
    }),
    { flight: 0, hotel: 0, ground: 0 }
  );
}

/**
 * Validate that attendee allocations reconcile to the trip's estimated cost
 * buckets (requester is assumed to take the unallocated remainder, so the
 * requirement is that extras don't overshoot the totals).
 */
export function validateAllocations(input: CreateTripInput) {
  if (!input.attendees || input.attendees.length === 0) return;
  const sums = attendeeSums(input.attendees);
  const flight = sums.flight > input.estFlightCost;
  const hotel = sums.hotel > input.estHotelCost;
  const ground = sums.ground > input.estGroundCost;
  if (flight || hotel || ground) {
    const which = [flight && "flight", hotel && "hotel", ground && "ground"]
      .filter(Boolean)
      .join(", ");
    throw new ServiceError(
      `Attendee allocations exceed the estimated cost for: ${which}. Allocations must reconcile to totals (requester takes the remainder).`
    );
  }
}

export async function createTripForUser(
  user: User & { org: Organization },
  input: CreateTripInput
) {
  validateTripInput(input);
  validateAllocations(input);

  const policy = await db.travelPolicy.findUnique({
    where: { orgId: user.orgId },
  });
  if (!policy) {
    throw new ServiceError("Organization has no travel policy configured.");
  }

  const result = evaluatePolicy(policy, user.org.baseCurrency, {
    currency: input.currency,
    estFlightCost: input.estFlightCost,
    estHotelCost: input.estHotelCost,
    estGroundCost: input.estGroundCost,
    startDate: input.startDate,
    endDate: input.endDate,
    attendees: input.attendees ?? [],
  });

  // High-risk destination: even an in-policy trip requires manual approval.
  const advisory = await db.travelAdvisory.findUnique({
    where: { country: input.destinationCountry },
  });
  const blockedByRisk =
    (policy.blockHighRiskDestinations ?? false) &&
    advisory !== null &&
    ["ORANGE", "RED"].includes(advisory.level);
  let autoApproved = result.autoApproved && !blockedByRisk;
  const policyFlags = [...result.flags];
  if (blockedByRisk) {
    autoApproved = false;
    policyFlags.push(
      `Destination advisory is ${advisory?.level} — requires manual approval and traveller acknowledgement.`
    );
  }

  const trip = await db.trip.create({
    data: {
      orgId: user.orgId,
      requesterId: user.id,
      purpose: input.purpose,
      originCity: input.originCity,
      originCountry: input.originCountry,
      destinationCity: input.destinationCity,
      destinationCountry: input.destinationCountry,
      destinationTier: input.destinationTier,
      startDate: input.startDate,
      endDate: input.endDate,
      currency: input.currency,
      estFlightCost: input.estFlightCost,
      estHotelCost: input.estHotelCost,
      estGroundCost: input.estGroundCost,
      emergencyContact: input.emergencyContact ?? null,
      status: autoApproved ? "APPROVED" : "PENDING_APPROVAL",
      autoApproved,
      policyFlags: policyFlags.join("\n"),
      // Requester always present as REQUESTER; allocate the cost remainder.
      attendees: {
        create: [
          {
            userId: user.id,
            role: "REQUESTER",
            currency: input.currency,
            departmentId: user.departmentId,
            allocatedFlight: Math.max(
              0,
              input.estFlightCost - attendeeSums(input.attendees ?? []).flight
            ),
            allocatedHotel: Math.max(
              0,
              input.estHotelCost - attendeeSums(input.attendees ?? []).hotel
            ),
            allocatedGround: Math.max(
              0,
              input.estGroundCost - attendeeSums(input.attendees ?? []).ground
            ),
          },
          ...(input.attendees ?? []).map((a) => ({
            userId: a.userId,
            role: "ATTENDEE" as const,
            currency: input.currency,
            departmentId: a.departmentId ?? null,
            allocatedFlight: a.allocatedFlight ?? 0,
            allocatedHotel: a.allocatedHotel ?? 0,
            allocatedGround: a.allocatedGround ?? 0,
          })),
        ],
      },
    },
  });

  if (autoApproved) {
    await generateTripCheckins(user.orgId, trip);
    await notify(
      user.orgId,
      attendeeUserIds({ requesterId: user.id, attendees: input.attendees }),
      "TRIP_APPROVED",
      `Your trip to ${trip.destinationCity} was auto-approved (within policy).`,
      trip.id
    );
  } else {
    const approverIdsForTrip = await submissionApproverIds({
      orgId: user.orgId,
      requesterId: user.id,
      policy,
    });
    await notify(
      user.orgId,
      approverIdsForTrip,
      "TRIP_SUBMITTED",
      `${user.name} requested a trip to ${trip.destinationCity}, ${trip.destinationCountry} — pending approval.`,
      trip.id
    );
  }

  return trip;
}

/**
 * Decide the current approval stage of a pending trip.
 *
 * Approval chain (policy.approvalLevels):
 * - 1: any ADMIN / TRAVEL_MANAGER / APPROVER decision is final.
 * - 2: stage 1 can be decided by any approver role; stage 2 (final sign-off)
 *   only by ADMIN or TRAVEL_MANAGER, and never by the same person who
 *   approved stage 1 (four-eyes principle).
 */
export async function decideTripForUser(
  user: User,
  tripId: string,
  decision: "APPROVED" | "REJECTED",
  comment: string | null
) {
  if (!["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role)) {
    throw new ServiceError("Not authorized to approve trips.");
  }

  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId, status: "PENDING_APPROVAL" },
    include: { approvals: true, attendees: { select: { userId: true } } },
  });
  if (!trip) throw new ServiceError("Trip not found or already decided.");

  const policy = await db.travelPolicy.findUnique({
    where: { orgId: user.orgId },
  });
  const levels = Math.max(1, Math.min(policy?.approvalLevels ?? 1, 2));
  const isFinalStage = trip.approvalStage >= levels;
  const notifyIds = attendeeUserIds(trip);

  // Manager-first routing: when enabled, the requester's line manager faces
  // first. Org approvers may not jump the queue unless the manager already
  // approved, the manager lacks an approver-grade role, or an admin/TM
  // escalates.
  if (policy?.managerApprovalRequired && trip.approvalStage === 1) {
    const requester = await db.user.findUnique({
      where: { id: trip.requesterId },
      select: { managerId: true },
    });
    const chain = requester?.managerId
      ? await resolveManagerChain(user.orgId, trip.requesterId)
      : [];
    const directManager =
      chain.length > 0 && requester
        ? await db.user.findUnique({
            where: { id: requester.managerId ?? "" },
            select: { id: true, role: true, managerId: true },
          })
        : null;
    const managerAlreadyApproved = trip.approvals.some(
      (a) => directManager && a.approverId === directManager.id
    );
    if (
      !mayDecideStage({
        managerFirst: true,
        requesterManagerId: requester?.managerId,
        directManager,
        actorRole: user.role,
        actorId: user.id,
        managerAlreadyApproved,
      })
    ) {
      throw new ServiceError(
        "Your manager must approve this trip first — organisation approvers cannot jump the queue."
      );
    }
  }

  if (isFinalStage && levels > 1) {
    if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
      throw new ServiceError("Final sign-off requires an admin or travel manager.");
    }
    if (trip.approvals.some((a) => a.approverId === user.id)) {
      throw new ServiceError(
        "You already approved an earlier stage — a different approver must give final sign-off."
      );
    }
  }

  if (decision === "REJECTED" || isFinalStage) {
    await db.$transaction([
      db.tripApproval.create({
        data: { tripId, approverId: user.id, decision, comment },
      }),
      db.trip.update({ where: { id: tripId }, data: { status: decision } }),
    ]);

    if (decision === "APPROVED") {
      await generateTripCheckins(user.orgId, trip);
    }

    await notify(
      user.orgId,
      notifyIds,
      decision === "APPROVED" ? "TRIP_APPROVED" : "TRIP_REJECTED",
      decision === "APPROVED"
        ? `Your trip to ${trip.destinationCity} was approved by ${user.name}.`
        : `Your trip to ${trip.destinationCity} was rejected by ${user.name}${comment ? `: "${comment}"` : "."}`,
      trip.id
    );
  } else {
    // Intermediate approval: advance to the next stage, stay pending.
    await db.$transaction([
      db.tripApproval.create({
        data: { tripId, approverId: user.id, decision, comment },
      }),
      db.trip.update({
        where: { id: tripId },
        data: { approvalStage: trip.approvalStage + 1 },
      }),
    ]);

    await notify(
      user.orgId,
      notifyIds,
      "TRIP_SUBMITTED",
      `${user.name} approved stage ${trip.approvalStage} of your trip to ${trip.destinationCity} — awaiting final sign-off.`,
      trip.id
    );
    const finalApprovers = await db.user.findMany({
      where: {
        orgId: user.orgId,
        role: { in: ["ADMIN", "TRAVEL_MANAGER"] },
        id: { not: user.id },
        isActive: true,
      },
      select: { id: true },
    });
    await notify(
      user.orgId,
      finalApprovers.map((a) => a.id),
      "TRIP_SUBMITTED",
      `Trip to ${trip.destinationCity} passed stage ${trip.approvalStage} — needs final sign-off.`,
      trip.id
    );
  }

  audit(
    user.orgId,
    { id: user.id, name: user.name },
    `TRIP_${decision}`,
    `${trip.originCity} → ${trip.destinationCity} (stage ${trip.approvalStage})${comment ? ` — "${comment}"` : ""}`
  );

  return db.trip.findUniqueOrThrow({ where: { id: tripId } });
}

export async function completeTripForUser(user: User, tripId: string) {
  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId, status: "APPROVED" },
  });
  if (!trip) throw new ServiceError("Trip not found or not approved.");
  if (
    trip.requesterId !== user.id &&
    !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
  ) {
    throw new ServiceError("Not authorized.");
  }

  return db.trip.update({
    where: { id: tripId },
    data: { status: "COMPLETED" },
  });
}
