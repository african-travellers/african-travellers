import { db } from "@/lib/db";

export type NotificationType =
  | "TRIP_SUBMITTED"
  | "TRIP_APPROVED"
  | "TRIP_REJECTED"
  | "ADVANCE_REQUESTED"
  | "ADVANCE_APPROVED"
  | "ADVANCE_REJECTED"
  | "EXPENSE_REPORT_SUBMITTED"
  | "EXPENSE_REPORT_APPROVED"
  | "EXPENSE_REPORT_REJECTED"
  | "EXPENSE_REPORT_REIMBURSED"
  | "DOCUMENT_EXPIRY"
  | "CHECKIN_DUE"
  | "CHECKIN_MISSED"
  | "SOS_RAISED"
  | "SOS_RESOLVED"
  | "AMENDMENT_PENDING"
  | "AMENDMENT_DECIDED"
  | "VISA_APPLICATION_UPDATED"
  | "VISA_APPLICATION_PENDING";

const SUBJECTS: Record<NotificationType, string> = {
  TRIP_SUBMITTED: "Trip request update",
  TRIP_APPROVED: "Trip approved",
  TRIP_REJECTED: "Trip rejected",
  ADVANCE_REQUESTED: "Cash advance requested",
  ADVANCE_APPROVED: "Cash advance update",
  ADVANCE_REJECTED: "Cash advance declined",
  EXPENSE_REPORT_SUBMITTED: "Expense report submitted",
  EXPENSE_REPORT_APPROVED: "Expense report approved",
  EXPENSE_REPORT_REJECTED: "Expense report rejected",
  EXPENSE_REPORT_REIMBURSED: "Expense report reimbursed",
  DOCUMENT_EXPIRY: "Travel document expiring",
  CHECKIN_DUE: "Trip check-in due",
  CHECKIN_MISSED: "Check-in missed",
  SOS_RAISED: "SOS raised",
  SOS_RESOLVED: "SOS resolved",
  AMENDMENT_PENDING: "Trip amendment requested",
  AMENDMENT_DECIDED: "Trip amendment decided",
  VISA_APPLICATION_UPDATED: "Visa application update",
  VISA_APPLICATION_PENDING: "Visa application risk",
};

/**
 * Creates in-app notifications and queues matching emails in the outbox.
 * A delivery worker (SMTP / WhatsApp provider) drains EmailOutbox rows —
 * until one is configured the in-app feed is the source of truth.
 */
export async function notify(
  orgId: string,
  userIds: string[],
  type: NotificationType,
  message: string,
  tripId?: string
) {
  if (userIds.length === 0) return;

  const recipients = await db.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, email: true },
  });
  if (recipients.length === 0) return;

  const devices = await db.device.findMany({
    where: { userId: { in: recipients.map((r) => r.id) } },
    select: { userId: true, token: true },
  });
  // One push row per device, keyed by token.
  const pushRows = devices.map((d) => ({
    orgId,
    toEmail: "",
    toToken: d.token,
    type: "PUSH" as const,
    subject: SUBJECTS[type],
    body: message,
  }));

  await db.$transaction([
    db.notification.createMany({
      data: recipients.map((r) => ({ orgId, userId: r.id, type, message, tripId })),
    }),
    db.emailOutbox.createMany({
      data: [
        ...recipients.map((r) => ({
          orgId,
          toEmail: r.email,
          subject: `African Travellers �?" ${SUBJECTS[type]}`,
          body: message,
        })),
        ...pushRows,
      ],
    }),
  ]);

  // Best-effort immediate delivery; no-op unless SMTP_* / EXPO_ACCESS_TOKEN set.
  import("./mailer").then(({ drainOutbox }) => drainOutbox()).catch(() => {});
  import("./push").then(({ drainPushOutbox }) => drainPushOutbox()).catch(() => {});
}

/** Everyone in the org who can approve trips, excluding the requester. */
export async function approverIds(orgId: string, excludeUserId?: string) {
  const approvers = await db.user.findMany({
    where: {
      orgId,
      role: { in: ["ADMIN", "TRAVEL_MANAGER", "APPROVER"] },
      isActive: true,
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
    select: { id: true },
  });
  return approvers.map((a) => a.id);
}
