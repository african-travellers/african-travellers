// Duty of care: check-in scheduling, SOS, advisory gating, insurance warnings.
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "./audit";
import { notify } from "./notifications";

export type CheckinInput = {
  tripId: string;
  startDate: Date;
  endDate: Date;
  intervalDays: number;
};

type TravelPolicyLike = {
  checkInIntervalDays?: number;
  checkInGraceHours?: number;
  requireInsurance?: boolean;
  blockHighRiskDestinations?: boolean;
};

/**
 * Pure scheduling: the ordered list of check-in keys + due dates for a trip.
 * START at day 0, then every `intervalDays` days while in trip, finally END.
 * Exported for tests.
 */
export function buildCheckinSchedule(input: CheckinInput) {
  const interval = Math.max(1, input.intervalDays);
  const out: { scheduleKey: string; dueAt: Date }[] = [];

  const startMs = input.startDate.getTime();
  const endMs = input.endDate.getTime();
  const totalDays = Math.max(
    1,
    Math.round((endMs - startMs) / (1000 * 60 * 60 * 24))
  );

  out.push({ scheduleKey: "START", dueAt: new Date(startMs) });
  let day = interval;
  let n = 1;
  while (day < totalDays) {
    out.push({
      scheduleKey: `DAY_${n}`,
      dueAt: new Date(startMs + day * 1000 * 60 * 60 * 24),
    });
    day += interval;
    n += 1;
  }
  out.push({ scheduleKey: "END", dueAt: new Date(endMs) });
  return out;
}

/** Generate TripCheckIn rows for every attendee on a trip. */
export async function generateCheckins(
  orgId: string,
  tripId: string,
  attendeeIds: string[],
  input: CheckinInput
) {
  const schedule = buildCheckinSchedule(input);
  return db.tripCheckIn.createMany({
    data: schedule.flatMap((s) =>
      attendeeIds.map((userId) => ({
        tripId,
        userId,
        scheduleKey: s.scheduleKey,
        dueAt: s.dueAt,
      }))
    ),
  });
}

export async function respondCheckin(
  user: User & { orgId: string },
  tripId: string,
  response: "OK" | "NEEDS_HELP"
) {
  const checkin = await db.tripCheckIn.findFirst({
    where: {
      trip: { id: tripId, orgId: user.orgId },
      userId: user.id,
      respondedAt: null,
    },
    orderBy: { dueAt: "asc" },
  });
  if (!checkin) {
    // Idempotent: no pending check-in (all responded or none scheduled).
    return null;
  }
  await db.tripCheckIn.update({
    where: { id: checkin.id },
    data: { respondedAt: new Date(), response },
  });
  if (response === "NEEDS_HELP") {
    await raiseSos(user, tripId, "Marked needing help in a check-in.");
  }
  return checkin;
}

/**
 * Due check-in reminders — called by the job runner. Pings the traveller
 * (in-app + outbox) the moment a scheduled check-in falls due, once.
 */
export async function sendDueCheckinReminders() {
  const now = new Date();
  const due = await db.tripCheckIn.findMany({
    where: {
      dueAt: { lte: now },
      respondedAt: null,
      response: null,
      reminderSentAt: null,
    },
    include: {
      trip: { include: { org: true, requester: true, attendees: { select: { userId: true } } } },
    },
  });
  for (const c of due) {
    await notify(
      c.trip.orgId,
      [c.userId],
      "CHECKIN_DUE",
      `Check-in due for trip to ${c.trip.destinationCity} (${c.scheduleKey}). Confirm you're safe.`,
      c.tripId
    );
    await db.tripCheckIn.update({
      where: { id: c.id },
      data: { reminderSentAt: now },
    });
  }
  return due.length;
}

/**
 * Missed check-ins (no response within grace period) — called by the job
 * runner. Escalates each missed check-in once via notification.
 */
export async function escalateMissedCheckins(graceHours = 8) {
  const cutoff = new Date(Date.now() - graceHours * 60 * 60 * 1000);
  const missed = await db.tripCheckIn.findMany({
    where: {
      respondedAt: null,
      response: null,
      dueAt: { lte: cutoff },
    },
    include: {
      trip: { include: { org: true, requester: true } },
    },
  });
  for (const c of missed) {
    const managers = await db.user.findMany({
      where: {
        orgId: c.trip.orgId,
        role: { in: ["ADMIN", "TRAVEL_MANAGER"] },
        isActive: true,
      },
      select: { id: true },
    });
    await notify(
      c.trip.orgId,
      managers.map((m) => m.id),
      "CHECKIN_MISSED",
      `No check-in from traveller on trip to ${c.trip.destinationCity} — respond and follow up (emergency contact: ${c.trip.emergencyContact ?? "not set"}).`,
      c.tripId
    );
    await db.tripCheckIn.update({
      where: { id: c.id },
      data: {
        reminderSentAt: new Date(),
        response: c.response ?? "NO_RESPONSE",
      },
    });
  }
  return missed.length;
}

export async function raiseSos(
  user: User & { orgId: string },
  tripId: string | null,
  detail?: string
) {
  const alert = await db.sosAlert.create({
    data: {
      orgId: user.orgId,
      userId: user.id,
      tripId,
      detail: detail ?? `${user.name} raised the alarm.`,
    },
  });

  const trip = tripId
    ? await db.trip.findFirst({
        where: { id: tripId, orgId: user.orgId },
        include: { requester: true, attendees: { select: { userId: true } } },
      })
    : null;

  const recipients = new Set<string>();
  if (trip?.requesterId) recipients.add(trip.requesterId);
  for (const a of trip?.attendees ?? []) recipients.add(a.userId);
  const mgrs = await db.user.findMany({
    where: {
      orgId: user.orgId,
      role: { in: ["ADMIN", "TRAVEL_MANAGER"] },
      isActive: true,
    },
    select: { id: true },
  });
  for (const m of mgrs) recipients.add(m.id);

  await notify(
    user.orgId,
    [...recipients].filter((id) => id !== user.id),
    "SOS_RAISED",
    `SOS raised for ${user.name}${trip ? ` on trip to ${trip.destinationCity}` : ""}. ${detail ?? ""}`.trim(),
    tripId ?? undefined
  );

  audit(
    user.orgId,
    { id: user.id, name: user.name },
    "SOS_RAISED",
    trip ? `Trip to ${trip.destinationCity}` : "General"
  );

  return alert;
}

export async function resolveSos(
  resolver: User & { orgId: string },
  sosId: string
) {
  const alert = await db.sosAlert.findFirst({
    where: { id: sosId, orgId: resolver.orgId, status: "OPEN" },
  });
  if (!alert) return null;
  const updated = await db.sosAlert.update({
    where: { id: sosId },
    data: { status: "RESOLVED", resolvedById: resolver.id, resolvedAt: new Date() },
  });
  audit(
    resolver.orgId,
    { id: resolver.id, name: resolver.name },
    "SOS_RESOLVED",
    `SOS ${sosId} resolved`
  );
  return updated;
}

export const ADVISORY_LEVELS = ["GREEN", "YELLOW", "ORANGE", "RED"] as const;
export type AdvisoryLevel = (typeof ADVISORY_LEVELS)[number];

/** Get the advisory for a destination country (or null if none). */
export function advisoryBlocksAutoApprove(
  advisory: { level: string } | null,
  policy: TravelPolicyLike | null
) {
  if (!advisory) return false;
  if (!["ORANGE", "RED"].includes(advisory.level)) return false;
  return policy?.blockHighRiskDestinations ?? false;
}

/** Warning if the org requires insurance. */
export function insuranceWarning(
  trip: { insuranceReference: string | null },
  policy: TravelPolicyLike | null
) {
  if (!policy?.requireInsurance) return null;
  if (trip.insuranceReference) return null;
  return "Travel insurance reference is missing — require it before departure.";
}