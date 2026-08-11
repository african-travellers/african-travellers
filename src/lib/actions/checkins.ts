"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { respondCheckin, raiseSos, resolveSos } from "@/lib/services/duty-of-care";

export type FormState = { error?: string; success?: string } | undefined;

export async function respondTripCheckin(formData: FormData) {
  const user = await requireUser();
  const tripId = String(formData.get("tripId") ?? "");
  const response = String(formData.get("response") ?? "OK");

  if (response !== "OK" && response !== "NEEDS_HELP") {
    throw new Error("Invalid check-in response.");
  }
  await respondCheckin(user, tripId, response as "OK" | "NEEDS_HELP");

  revalidatePath(`/trips/${tripId}`);
  revalidatePath("/duty-of-care");
}

export async function raiseSosAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const tripIdRaw = formData.get("tripId");
  const tripId = tripIdRaw && String(tripIdRaw) ? String(tripIdRaw) : null;
  const detail = String(formData.get("detail") ?? "").trim() || undefined;

  try {
    await raiseSos(user, tripId, detail);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not raise SOS.",
    };
  }

  if (tripId) revalidatePath(`/trips/${tripId}`);
  revalidatePath("/duty-of-care");
  return { success: "SOS raised — emergency contact and travel managers notified." };
}

export async function resolveSosAction(formData: FormData) {
  const user = await requireUser();
  const sosId = String(formData.get("sosId") ?? "");
  await resolveSos(user, sosId);

  revalidatePath("/duty-of-care");
}