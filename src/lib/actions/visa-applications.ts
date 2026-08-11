"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import {
  VISA_STATUSES,
  createVisaApplication,
  updateVisaApplication,
  type VisaStatus,
} from "@/lib/services/visa-applications";

export type FormState = { error?: string; success?: string } | undefined;

export async function createVisaApplicationAction(
  prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const fromCountry = String(formData.get("fromCountry") ?? "").trim().toUpperCase();
  const toCountry = String(formData.get("toCountry") ?? "").trim().toUpperCase();
  const tripIdRaw = formData.get("tripId");
  const tripId = tripIdRaw && String(tripIdRaw) ? String(tripIdRaw) : undefined;
  const expectedAtRaw = String(formData.get("expectedAt") ?? "");
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!fromCountry || !toCountry || fromCountry === toCountry) {
    return { error: "A valid passport→destination corridor is required." };
  }

  try {
    await createVisaApplication(user, {
      fromCountry,
      toCountry,
      tripId,
      expectedAt: expectedAtRaw ? new Date(expectedAtRaw) : null,
      notes,
    });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not create application." };
  }

  revalidatePath("/visa-guide");
  if (tripId) revalidatePath(`/trips/${tripId}`);
  return { success: "Visa application created." };
}

export async function updateVisaApplicationAction(
  prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as VisaStatus;
  const expectedAtRaw = String(formData.get("expectedAt") ?? "");
  const setExpected = formData.get("setExpected") === "1";

  if (!VISA_STATUSES.includes(status)) {
    return { error: "Invalid visa status." };
  }

  try {
    await updateVisaApplication(user, id, {
      status,
      expectedAt: setExpected && expectedAtRaw ? new Date(expectedAtRaw) : undefined,
    });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update application." };
  }

  revalidatePath("/visa-guide");
  revalidatePath("/team");
  return { success: "Visa application updated." };
}