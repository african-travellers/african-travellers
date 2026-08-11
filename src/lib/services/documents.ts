// Document vault: expiry math and corridor-compatibility checks.
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { notify } from "./notifications";

const DAY = 24 * 60 * 60 * 1000;
export const VALIDITY_BUFFER_MONTHS = 6;

/**
 * Alerts due for a single document at the 90/60/30/0 windows (days until
 * expiry). Pure + deterministic so it's unit-testable:
 *   daysUntil 92 → []
 *   daysUntil 88 → ["90"]
 *   daysUntil 25 → ["30"]
 *   daysUntil -3 → ["0"] (expired)
 */
export function expiryAlertBuckets(
  now: Date,
  expiry: Date
): { bucket: string; daysUntil: number }[] {
  const daysUntil = Math.floor((expiry.getTime() - now.getTime()) / DAY);
  const buckets: { bucket: string; daysUntil: number }[] = [];
  if (daysUntil <= 90 && daysUntil > 60) {
    buckets.push({ bucket: "90", daysUntil });
  }
  if (daysUntil <= 60 && daysUntil > 30) {
    buckets.push({ bucket: "60", daysUntil });
  }
  if (daysUntil <= 30 && daysUntil > 0) {
    buckets.push({ bucket: "30", daysUntil });
  }
  if (daysUntil <= 0) {
    buckets.push({ bucket: "0", daysUntil });
  }
  return buckets;
}

/**
 * Job: scan every travel document near expiry (90/60/30 windows and expired)
 * and notify the owner once per bucket + per document.
 */
export async function documentExpiryAlerts() {
  const cutoff = new Date(Date.now() + 90 * DAY);
  const docs = await db.travelDocument.findMany({
    where: { expiryDate: { not: null, lte: cutoff } },
    include: { user: true },
  });
  let sent = 0;
  for (const d of docs) {
    const buckets = expiryAlertBuckets(new Date(), d.expiryDate!);
    for (const b of buckets) {
      const key = `doc:${d.id}:bucket:${b.bucket}`;
      const already = await db.notification.findFirst({
        where: {
          userId: d.userId,
          type: "DOCUMENT_EXPIRY",
          message: { startsWith: key },
          createdAt: { gt: new Date(Date.now() - 30 * DAY) },
        },
      });
      if (already) continue;
      const label = d.type.replaceAll("_", " ").toLowerCase();
      const msg =
        b.bucket === "0"
          ? `${key} | Your ${label} has expired. Renew before booking international travel.`
          : `${key} | Your ${label} expires in ${b.daysUntil} day(s). Many countries require 6 months' validity on entry.`;
      await notify(d.orgId, [d.userId], "DOCUMENT_EXPIRY", msg);
      sent++;
    }
  }
  return sent;
}

export type CorridorCheck = {
  ok: boolean;
  warnings: string[];
  passport?: { expiryDate: Date | null } | null;
  validVisaDocs: { id: string; documentNumber: string | null; expiryDate: Date | null }[];
};

/**
 * Pure: does a passport still have 6 months' validity past the trip return?
 * Returns a human-readable warning or null when it clears.
 */
export function passportValidityWarnings(
  now: Date,
  passport: { expiryDate: Date | null } | undefined,
  endDate: Date
): string[] {
  const warnings: string[] = [];
  const minValidity = new Date(
    endDate.getTime() + VALIDITY_BUFFER_MONTHS * 30 * DAY
  );
  if (!passport?.expiryDate) {
    warnings.push(
      "No passport on file for this corridor — upload one to clear the check."
    );
  } else if (passport.expiryDate.getTime() < minValidity.getTime()) {
    warnings.push(
      `Passport expires ${Math.floor((passport.expiryDate.getTime() - now.getTime()) / DAY)} day(s) from now — must remain valid for 6 months after the trip return date.`
    );
  }
  return warnings;
}

/**
 * Corridor compatibility for a proposed trip: the traveller must hold a
 * PASSPORT for the trip's passport country that stays valid for 6 months
 * past the return date. Also surfaces visa documents valid for the date range.
 */
export async function corridorCompatibility(
  orgId: string,
  userId: string,
  passportCountry: string,
  endDate: Date
): Promise<CorridorCheck> {
  const docs = await db.travelDocument.findMany({
    where: { orgId, userId },
  });
  const passport = docs.find(
    (d) => d.type === "PASSPORT" && d.documentCountry === passportCountry
  );
  const warnings = passportValidityWarnings(new Date(), passport, endDate);

  const validVisaDocs = docs.filter(
    (d) =>
      d.type === "VISA" &&
      d.documentCountry === passportCountry &&
      d.expiryDate &&
      d.expiryDate.getTime() > endDate.getTime()
  );

  return { ok: warnings.length === 0, warnings, passport, validVisaDocs };
}