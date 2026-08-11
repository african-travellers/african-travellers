"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { saveUpload } from "@/lib/services/uploads";
import { ServiceError } from "@/lib/services/trips";
import { computeTaxFields } from "@/lib/services/accounting";
import { extractReceipt, ocrEnabled } from "@/lib/services/ocr";

export type FormState = { error?: string } | undefined;

const CATEGORIES = [
  "FLIGHT",
  "ACCOMMODATION",
  "GROUND_TRANSPORT",
  "MEALS",
  "VISA_FEES",
  "COMMUNICATION",
  "OTHER",
] as const;

export async function addExpense(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();

  const tripId = String(formData.get("tripId") ?? "");
  const category = String(formData.get("category") ?? "");
  const amount = Number(formData.get("amount") ?? 0);
  const currency = String(formData.get("currency") ?? user.org.baseCurrency);
  const note = String(formData.get("note") ?? "").trim() || null;
  const taxRateRaw = formData.get("taxRate");
  const taxRate = taxRateRaw ? Number(taxRateRaw) : null;
  const taxInclusive = formData.get("taxInclusive") !== "false";
  const taxSourceRaw = String(formData.get("taxSource") ?? "NONE");
  const taxSource = taxSourceRaw === "NONE" ? "NONE" : taxSourceRaw;
  const attendeeIdRaw = formData.get("attendeeId");
  const attendeeId = attendeeIdRaw && String(attendeeIdRaw) ? String(attendeeIdRaw) : null;

  if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
    return { error: "Invalid category." };
  }
  if (isNaN(amount) || amount <= 0) {
    return { error: "Amount must be a positive number." };
  }
  if (taxRate !== null && (isNaN(taxRate) || taxRate < 0 || taxRate > 1)) {
    return { error: "Tax rate must be between 0 and 1 (e.g. 0.16 for 16%)." };
  }

  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId },
  });
  if (!trip) return { error: "Trip not found." };
  if (
    trip.requesterId !== user.id &&
    !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
  ) {
    return { error: "You can only log expenses on your own trips." };
  }

  let receiptPath: string | null = null;
  const receipt = formData.get("receipt");
  if (receipt instanceof File && receipt.size > 0) {
    try {
      receiptPath = await saveUpload(receipt, "receipt");
    } catch (e) {
      if (e instanceof ServiceError) return { error: e.message };
      throw e;
    }
  }

  // OCR hook: when enabled, extract a preview snapshot and check it against
  // the user-entered amount. Prefills are for review only — never autosubmit.
  let ocrData: string | null = null;
  let ocrStatus = "NONE";
  let receiptMatches = false;
  if (receiptPath && ocrEnabled() && receipt instanceof File) {
    try {
      const extract = await extractReceipt(Buffer.from(await receipt.arrayBuffer()));
      if (Object.keys(extract).length > 0) {
        ocrData = JSON.stringify(extract);
        if (typeof extract.total === "number" && isFinite(extract.total) && extract.total > 0) {
          receiptMatches = Math.abs(extract.total - amount) / amount <= 0.02;
          ocrStatus = receiptMatches ? "EXTRACTED" : "MISMATCH";
        } else {
          ocrStatus = "EXTRACTED";
        }
      }
    } catch {
      // OCR is best-effort; never block expense capture on extraction failure.
      ocrStatus = "NONE";
    }
  }

  if (attendeeId) {
    const attendee = await db.tripAttendee.findFirst({
      where: { id: attendeeId, tripId },
      select: { id: true, userId: true, role: true },
    });
    if (!attendee) return { error: "Attendee not found on this trip." };
    // Anyone can attribute an expense to any attendee, but non-managers can
    // only attribute to themselves.
    const isManager = ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);
    if (!isManager && attendee.userId !== user.id) {
      return { error: "You can only log expenses for yourself." };
    }
  }

  const tax = computeTaxFields(
    amount,
    currency,
    user.org.baseCurrency,
    taxRate,
    taxInclusive
  );

  await db.expense.create({
    data: {
      tripId,
      userId: user.id,
      category: category as (typeof CATEGORIES)[number],
      amount,
      currency,
      convertedAmount: tax.grossAmount,
      taxRate,
      taxAmount: tax.taxAmount ? Math.round(tax.taxAmount) : null,
      taxInclusive,
      taxSource: taxRate ? (taxSource as string) : "NONE",
      note,
      receiptPath,
      attendeeId,
      ocrData,
      ocrStatus,
      receiptMatches,
    },
  });

  revalidatePath(`/trips/${tripId}`);
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  return undefined;
}
