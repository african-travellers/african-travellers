"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { proposeAmendment, decideAmendment } from "@/lib/services/amendments";
import { ServiceError } from "@/lib/services/trips";

export type FormState = { error?: string; success?: string } | undefined;

export async function proposeTripAmendment(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const tripId = String(formData.get("tripId") ?? "");
  const field = String(formData.get("field") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const oldValue = String(formData.get("oldValue") ?? "").trim();

  let newValue: string;
  switch (field) {
    case "DATES": {
      const start = String(formData.get("startDate") ?? "");
      const end = String(formData.get("endDate") ?? "");
      newValue = `${start}|${end}`;
      break;
    }
    case "DESTINATION": {
      const city = String(formData.get("destCity") ?? "").trim();
      const country = String(formData.get("destCountry") ?? "").trim();
      newValue = `${city}|${country}`;
      break;
    }
    case "COSTS": {
      newValue = [
        formData.get("flightCost"),
        formData.get("hotelCost"),
        formData.get("groundCost"),
      ]
        .map((v) => String(v ?? ""))
        .join("|");
      break;
    }
    default:
      newValue = String(formData.get("newValue") ?? "").trim();
  }

  try {
    await proposeAmendment(
      user,
      tripId,
      field as never,
      newValue,
      reason,
      oldValue
    );
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }

  revalidatePath(`/trips/${tripId}`);
  return { success: "Amendment proposed — pending approval." };
}

export async function decideTripAmendment(formData: FormData) {
  const user = await requireUser();
  const amendmentId = String(formData.get("amendmentId") ?? "");
  const decision = String(formData.get("decision") ?? "");

  if (decision !== "APPROVED" && decision !== "REJECTED") {
    throw new Error("Invalid decision.");
  }

  const amendment = await decideAmendment(
    user,
    amendmentId,
    decision as "APPROVED" | "REJECTED"
  );

  revalidatePath(`/trips/${amendment.tripId}`);
  revalidatePath("/trips");
}