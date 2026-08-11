"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ServiceError } from "@/lib/services/trips";

export type FormState = { error?: string; success?: string } | undefined;

/**
 * Add an extra traveller (ATTENDEE) to an existing trip with cost allocations
 * in the trip's currency. Allocations for a bucket can't exceed the trip's
 * estimate (the requester takes the remainder).
 */
export async function addAttendee(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();

  const tripId = String(formData.get("tripId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const allocatedFlight = Number(formData.get("allocatedFlight") ?? 0);
  const allocatedHotel = Number(formData.get("allocatedHotel") ?? 0);
  const allocatedGround = Number(formData.get("allocatedGround") ?? 0);

  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId },
    include: { attendees: true },
  });
  if (!trip) return { error: "Trip not found." };
  if (
    trip.requesterId !== user.id &&
    !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
  ) {
    return { error: "You can only add travellers to your own trips." };
  }
  if (trip.status !== "PENDING_APPROVAL" && trip.status !== "APPROVED") {
    return { error: "Attendees can only be added before the trip completes." };
  }

  const member = await db.user.findFirst({
    where: { id: userId, orgId: user.orgId, isActive: true },
  });
  if (!member) return { error: "Attendee not found in your organization." };
  if (trip.attendees.some((a) => a.userId === userId)) {
    return { error: "That traveller is already on this trip." };
  }
  if (
    [allocatedFlight, allocatedHotel, allocatedGround].some((n) => isNaN(n) || n < 0)
  ) {
    return { error: "Allocations must be non-negative numbers." };
  }

  try {
    await assignAttendee(
      trip,
      userId,
      member.departmentId,
      allocatedFlight,
      allocatedHotel,
      allocatedGround
    );
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }

  revalidatePath(`/trips/${tripId}`);
  return { success: `${member.name} added to the trip.` };
}

async function assignAttendee(
  trip: { id: string; currency: string; estFlightCost: number; estHotelCost: number; estGroundCost: number; attendees: { userId: string; allocatedFlight: number | null; allocatedHotel: number | null; allocatedGround: number | null }[] },
  userId: string,
  departmentId: string | null,
  allocatedFlight: number,
  allocatedHotel: number,
  allocatedGround: number
) {
  const used = (bucket: "allocatedFlight" | "allocatedHotel" | "allocatedGround") =>
    trip.attendees.reduce((sum, a) => sum + (a[bucket] ?? 0), 0);

  const newAlloc = {
    allocatedFlight,
    allocatedHotel,
    allocatedGround,
  };
  const caps = {
    allocatedFlight: trip.estFlightCost,
    allocatedHotel: trip.estHotelCost,
    allocatedGround: trip.estGroundCost,
  };

  const over = (
    ["allocatedFlight", "allocatedHotel", "allocatedGround"] as const
  ).filter((b) => used(b) + newAlloc[b] > caps[b]);
  if (over.length > 0) {
    throw new ServiceError(
      `Allocations exceed the trip estimate for: ${over
        .map((b) => b.replace("allocated", "").toLowerCase())
        .join(", ")}. The requester takes the remainder of each bucket.`
    );
  }

  await db.tripAttendee.create({
    data: {
      tripId: trip.id,
      userId,
      role: "ATTENDEE",
      currency: trip.currency,
      departmentId,
      allocatedFlight,
      allocatedHotel,
      allocatedGround,
    },
  });
}