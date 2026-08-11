"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { decideAdvance, requestAdvance } from "@/lib/services/advances";
import { ServiceError } from "@/lib/services/trips";

export type FormState = { error?: string } | undefined;

export async function createAdvance(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const tripId = String(formData.get("tripId") ?? "");

  try {
    await requestAdvance(
      user,
      tripId,
      Number(formData.get("amount") ?? 0),
      String(formData.get("currency") ?? user.org.baseCurrency),
      String(formData.get("note") ?? "").trim() || null
    );
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }

  revalidatePath(`/trips/${tripId}`);
  return undefined;
}

export async function updateAdvance(formData: FormData) {
  const user = await requireUser();
  const advanceId = String(formData.get("advanceId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const tripId = String(formData.get("tripId") ?? "");

  if (!["APPROVED", "REJECTED", "PAID"].includes(decision)) {
    throw new Error("Invalid decision.");
  }
  await decideAdvance(user, advanceId, decision as "APPROVED" | "REJECTED" | "PAID");
  revalidatePath(`/trips/${tripId}`);
}
