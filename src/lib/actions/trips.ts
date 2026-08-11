"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import {
  createTripForUser,
  decideTripForUser,
  completeTripForUser,
  ServiceError,
} from "@/lib/services/trips";

export type FormState = { error?: string } | undefined;

export async function createTrip(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();

  let tripId: string;
  try {
    // Attendees come as repeated form fields: attendeeUserId[], attendeeDept[],
    // attendeeFlight[], attendeeHotel[], attendeeGround[].
    const attendeeIds = formData.getAll("attendeeUserId").map(String);
    const attendees =
      attendeeIds.length === 0
        ? []
        : attendeeIds
            .filter((id) => id)
            .map((id, i) => ({
              userId: id,
              departmentId:
                String(formData.getAll("attendeeDept")[i] ?? "").trim() || null,
              allocatedFlight: Number(
                formData.getAll("attendeeFlight")[i] ?? 0
              ),
              allocatedHotel: Number(formData.getAll("attendeeHotel")[i] ?? 0),
              allocatedGround: Number(
                formData.getAll("attendeeGround")[i] ?? 0
              ),
            }));
    const trip = await createTripForUser(user, {
      purpose: String(formData.get("purpose") ?? "").trim(),
      originCity: String(formData.get("originCity") ?? "").trim(),
      originCountry: String(formData.get("originCountry") ?? ""),
      destinationCity: String(formData.get("destinationCity") ?? "").trim(),
      destinationCountry: String(formData.get("destinationCountry") ?? ""),
      destinationTier: Number(formData.get("destinationTier") ?? 2),
      startDate: new Date(String(formData.get("startDate") ?? "")),
      endDate: new Date(String(formData.get("endDate") ?? "")),
      currency: String(formData.get("currency") ?? user.org.baseCurrency),
      estFlightCost: Number(formData.get("estFlightCost") ?? 0),
      estHotelCost: Number(formData.get("estHotelCost") ?? 0),
      estGroundCost: Number(formData.get("estGroundCost") ?? 0),
      emergencyContact:
        String(formData.get("emergencyContact") ?? "").trim() || null,
      attendees,
    });
    tripId = trip.id;
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }

  revalidatePath("/trips");
  revalidatePath("/dashboard");
  redirect(`/trips/${tripId}`);
}

export async function decideTrip(formData: FormData) {
  const user = await requireUser();

  const tripId = String(formData.get("tripId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const comment = String(formData.get("comment") ?? "").trim() || null;

  if (decision !== "APPROVED" && decision !== "REJECTED") {
    throw new Error("Invalid decision.");
  }

  await decideTripForUser(user, tripId, decision, comment);

  revalidatePath("/approvals");
  revalidatePath(`/trips/${tripId}`);
  revalidatePath("/dashboard");
}

export async function completeTrip(formData: FormData) {
  const user = await requireUser();
  const tripId = String(formData.get("tripId") ?? "");

  await completeTripForUser(user, tripId);

  revalidatePath(`/trips/${tripId}`);
  revalidatePath("/trips");
  revalidatePath("/dashboard");
}
