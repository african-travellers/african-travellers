// Background jobs: trip lifecycle automation, reminders, FX refresh, and
// outbox delivery. Invoked every 10 minutes by instrumentation.ts and
// on demand via POST /api/jobs/run (for external cron in production).
import { db } from "@/lib/db";
import { refreshRates } from "@/lib/fx";
import { drainOutbox } from "./mailer";
import { drainPushOutbox } from "./push";
import { notify } from "./notifications";
import { escalateMissedCheckins, sendDueCheckinReminders } from "./duty-of-care";
import { documentExpiryAlerts } from "./documents";
import { visaDeadlineAlerts } from "./visa-applications";

const DAY = 24 * 60 * 60 * 1000;

/** Approved trips whose end date passed become COMPLETED automatically. */
async function autoCompleteTrips() {
  const overdue = await db.trip.findMany({
    where: { status: "APPROVED", endDate: { lt: new Date() } },
    include: { requester: true },
  });
  for (const trip of overdue) {
    await db.trip.update({ where: { id: trip.id }, data: { status: "COMPLETED" } });
    await notify(
      trip.orgId,
      [trip.requesterId],
      "TRIP_SUBMITTED",
      `Your trip to ${trip.destinationCity} is complete — log any remaining expenses so finance can reconcile.`,
      trip.id
    );
  }
  return overdue.length;
}

/** Nudge finance about completed trips unreconciled for 7+ days (deduped/7d). */
async function reconciliationReminders() {
  const stale = await db.trip.findMany({
    where: {
      status: "COMPLETED",
      reconciledAt: null,
      updatedAt: { lt: new Date(Date.now() - 7 * DAY) },
    },
  });
  let sent = 0;
  for (const trip of stale) {
    const admins = await db.user.findMany({
      where: {
        orgId: trip.orgId,
        role: { in: ["ADMIN", "TRAVEL_MANAGER"] },
        isActive: true,
      },
      select: { id: true },
    });
    const already = await db.notification.findFirst({
      where: {
        tripId: trip.id,
        message: { contains: "awaiting reconciliation" },
        createdAt: { gt: new Date(Date.now() - 7 * DAY) },
      },
    });
    if (already || admins.length === 0) continue;
    await notify(
      trip.orgId,
      admins.map((a) => a.id),
      "TRIP_SUBMITTED",
      `Trip to ${trip.destinationCity} is awaiting reconciliation (completed ${Math.round((Date.now() - trip.endDate.getTime()) / DAY)} days ago).`,
      trip.id
    );
    sent++;
  }
  return sent;
}

let running = false;

/**
 * TODO(phase-2): recurring trip instantiation. MVP ships templates only.
 * The intended loop: find templates flagged to recur (schedule column not yet
 * modeled), then on each tick create trips from the template for users whose
 * role appears in `attendanceRoles`, offsetting dates by `defaultStartOffsetDays`
 * and reusing the previous trip's iteration date minus N days per the spec
 * ("@monthly reuse existing trip dates minus N days"). Must run inside the
 * per-org scoping boundary and write BULK audit entries.
 */
async function templateRecurrence() {
  // Safe no-op: no recurrence columns exist yet.
  return 0;
}

export async function runJobs() {
  if (running) return { skipped: true };
  running = true;
  try {
    const fx = await refreshRates();
    const completed = await autoCompleteTrips();
    const expiry = await documentExpiryAlerts();
    const reminders = await reconciliationReminders();
    const dueCheckins = await sendDueCheckinReminders();
    const missed = await escalateMissedCheckins();
    const visaAlerts = await visaDeadlineAlerts();
    const regen = await templateRecurrence();
    const outbox = await drainOutbox(50);
    const push = await drainPushOutbox(50);
    return { skipped: false, fx: fx.source, completed, expiry, reminders, dueCheckins, missed, visaAlerts, regen, outbox, push };
  } finally {
    running = false;
  }
}
