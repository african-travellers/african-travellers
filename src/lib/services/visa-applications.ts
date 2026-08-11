// Visa application tracking: status lifecycle, audit, and deadline warnings.
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "./audit";
import { notify } from "./notifications";
import { ServiceError } from "./trips";

export const VISA_STATUSES = [
  "NOT_STARTED",
  "DOCUMENTS_GATHERED",
  "SUBMITTED",
  "BIOMETRIC",
  "PROCESSING",
  "APPROVED",
  "REFUSED",
  "ISSUED",
  "PICKUP",
] as const;
export type VisaStatus = (typeof VISA_STATUSES)[number];

export type CreateVisaApplicationInput = {
  fromCountry: string;
  toCountry: string;
  tripId?: string;
  visaId?: string;
  documentKeys?: string[]; // corridor documents checklist to snapshot
  embassy?: string | null;
  expectedAt?: Date | null;
  notes?: string | null;
};

export async function createVisaApplication(
  user: User & { orgId: string },
  input: CreateVisaApplicationInput
) {
  const corridor = await db.visaRequirement.findUnique({
    where: {
      fromCountry_toCountry: {
        fromCountry: input.fromCountry,
        toCountry: input.toCountry,
      },
    },
  });
  const defaultChecklist =
    corridor?.documents ? corridor.documents.split(",").map((s) => s.trim()).filter(Boolean) : [];

  const app = await db.visaApplication.create({
    data: {
      orgId: user.orgId,
      userId: user.id,
      tripId: input.tripId ?? null,
      fromCountry: input.fromCountry,
      toCountry: input.toCountry,
      status: "NOT_STARTED",
      documentsChecklist:
        (input.documentKeys && input.documentKeys.length > 0
          ? input.documentKeys
          : defaultChecklist
        ).join(","),
      embassy: input.embassy ?? null,
      expectedAt: input.expectedAt ?? null,
      notes: input.notes ?? null,
    },
  });

  audit(
    user.orgId,
    { id: user.id, name: user.name },
    "VISA_APPLICATION_UPDATED",
    `Created visa application ${input.fromCountry} → ${input.toCountry}`
  );

  return app;
}

export type UpdateVisaApplicationInput = {
  status?: VisaStatus;
  appliedAt?: Date | null;
  expectedAt?: Date | null;
  decisionAt?: Date | null;
  embassy?: string | null;
  notes?: string | null;
};

export async function updateVisaApplication(
  actor: User & { orgId: string },
  applicationId: string,
  input: UpdateVisaApplicationInput
) {
  const app = await db.visaApplication.findFirst({
    where: { id: applicationId, orgId: actor.orgId },
  });
  if (!app) throw new ServiceError("Visa application not found.");

  const data: Record<string, unknown> = {};
  if (input.status && VISA_STATUSES.includes(input.status)) data.status = input.status;
  if (input.appliedAt !== undefined) data.appliedAt = input.appliedAt;
  if (input.expectedAt !== undefined) data.expectedAt = input.expectedAt;
  if (input.decisionAt !== undefined) data.decisionAt = input.decisionAt;
  if (input.embassy !== undefined) data.embassy = input.embassy;
  if (input.notes !== undefined) data.notes = input.notes;

  const updated = await db.visaApplication.update({
    where: { id: applicationId },
    data,
  });

  audit(
    actor.orgId,
    { id: actor.id, name: actor.name },
    "VISA_APPLICATION_UPDATED",
    `${app.fromCountry} → ${app.toCountry} set to ${updated.status}`
  );

  return updated;
}

/**
 * Deadline/risk warnings for a trip's visa applications:
 *  - missed expectedAt, or expectedAt after departures
 *  - APPROVED/ISSUED visa expiring before the trip ends
 */
export async function visaTripWarnings(
  orgId: string,
  trip: {
    id: string;
    destinationCountry: string;
    startDate: Date;
    endDate: Date;
  }
): Promise<string[]> {
  const apps = await db.visaApplication.findMany({
    where: { orgId, tripId: trip.id },
  });
  const warnings: string[] = [];
  for (const a of apps) {
    if (a.expectedAt) {
      if (a.expectedAt.getTime() < Date.now() && ["NOT_STARTED", "DOCUMENTS_GATHERED", "SUBMITTED", "BIOMETRIC", "PROCESSING"].includes(a.status)) {
        warnings.push(`${a.toCountry} visa was expected by ${a.expectedAt.toDateString()} but is still ${a.status.replaceAll("_", " ").toLowerCase()}.`);
      }
      if (a.expectedAt.getTime() > trip.startDate.getTime()) {
        warnings.push(`Visas may not clear before departure — expected decision ${a.expectedAt.toDateString()}, trip starts ${trip.startDate.toDateString()}.`);
      }
    }
    if (["APPROVED", "ISSUED", "PICKUP"].includes(a.status) && a.decisionAt) {
      // Surface decision expiry risk: APPROVED visa typically valid `validityDays`.
      const corridor = await db.visaRequirement.findUnique({
        where: {
          fromCountry_toCountry: { fromCountry: a.fromCountry, toCountry: a.toCountry },
        },
      });
      const validityDays = corridor?.validityDays;
      if (validityDays) {
        const expires = new Date(a.decisionAt.getTime() + validityDays * 24 * 60 * 60 * 1000);
        if (expires.getTime() < trip.endDate.getTime()) {
          warnings.push(`Approved ${a.toCountry} visa valid only until ${expires.toDateString()} — trip ends ${trip.endDate.toDateString()}.`);
        }
      }
    }
  }
  return warnings;
}

/** Job: notify traveller + travel managers when the expectedAt deadline is missed. */
export async function visaDeadlineAlerts() {
  const now = new Date();
  const apps = await db.visaApplication.findMany({
    where: {
      expectedAt: { not: null, lt: now },
      status: { in: ["NOT_STARTED", "DOCUMENTS_GATHERED", "SUBMITTED", "BIOMETRIC", "PROCESSING"] },
      updatedAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    },
  });
  let notified = 0;
  for (const a of apps) {
    const managers = await db.user.findMany({
      where: {
        orgId: a.orgId,
        role: { in: ["ADMIN", "TRAVEL_MANAGER"] },
        isActive: true,
      },
      select: { id: true },
    });
    await notify(
      a.orgId,
      [a.userId, ...managers.map((m) => m.id)],
      "VISA_APPLICATION_PENDING",
      `Visa application ${a.fromCountry} → ${a.toCountry} was expected by ${a.expectedAt?.toDateString()} but has not been decided.`,
      a.tripId ?? undefined
    );
    notified++;
  }
  return notified;
}