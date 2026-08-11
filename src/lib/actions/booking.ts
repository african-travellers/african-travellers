"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { tripNights } from "@/lib/policy";
import { bookOffer, cancelBooking } from "@/lib/services/booking";
import { reconcileTrip } from "@/lib/services/reconciliation";
import { ServiceError } from "@/lib/services/trips";

export type FormState = { error?: string } | undefined;

export async function book(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const tripId = String(formData.get("tripId") ?? "");
  const reference = String(formData.get("reference") ?? "");

  try {
    const trip = await db.trip.findFirst({
      where: { id: tripId, orgId: user.orgId },
    });
    if (!trip) return { error: "Trip not found." };
    const policy = await db.travelPolicy.findUnique({
      where: { orgId: user.orgId },
    });
    await bookOffer(
      user,
      tripId,
      reference,
      tripNights(trip.startDate, trip.endDate),
      policy?.maxHotelPerNight ?? Number.MAX_SAFE_INTEGER
    );
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }
  revalidatePath(`/trips/${tripId}`);
  return undefined;
}

export async function cancelTripBooking(formData: FormData) {
  const user = await requireUser();
  const bookingId = String(formData.get("bookingId") ?? "");
  const tripId = String(formData.get("tripId") ?? "");
  await cancelBooking(user, bookingId);
  revalidatePath(`/trips/${tripId}`);
}

export async function reconcile(formData: FormData) {
  const user = await requireUser();
  const tripId = String(formData.get("tripId") ?? "");
  await reconcileTrip(user, tripId);
  revalidatePath(`/trips/${tripId}`);
  revalidatePath("/dashboard");
}
