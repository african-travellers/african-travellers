"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export type FormState = { error?: string; success?: string } | undefined;

export async function acknowledgeAdvisory(formData: FormData) {
  const user = await requireUser();
  const tripId = String(formData.get("tripId") ?? "");

  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId },
  });
  if (!trip) return;

  await db.trip.update({
    where: { id: tripId },
    data: { advisoryAckAt: new Date() },
  });

  revalidatePath(`/trips/${tripId}`);
  revalidatePath("/duty-of-care");
}

export async function updateTripInsurance(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const tripId = String(formData.get("tripId") ?? "");
  const insuranceProvider = String(formData.get("insuranceProvider") ?? "").trim() || null;
  const insuranceReference = String(formData.get("insuranceReference") ?? "").trim() || null;

  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId },
  });
  if (!trip) return { error: "Trip not found." };
  if (!insuranceReference) {
    return { error: "Insurance reference is required." };
  }

  await db.trip.update({
    where: { id: tripId },
    data: { insuranceProvider, insuranceReference },
  });

  revalidatePath(`/trips/${tripId}`);
  return { success: "Insurance details saved." };
}