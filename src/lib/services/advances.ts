// Cash advances against approved trips.
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "./audit";
import { notify } from "./notifications";
import { executePayout } from "./payments";
import { ServiceError } from "./trips";

export async function requestAdvance(
  user: User,
  tripId: string,
  amount: number,
  currency: string,
  note: string | null
) {
  if (isNaN(amount) || amount <= 0) {
    throw new ServiceError("Advance amount must be a positive number.");
  }
  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId },
  });
  if (!trip) throw new ServiceError("Trip not found.");
  if (trip.status !== "APPROVED") {
    throw new ServiceError("Advances can only be requested on approved trips.");
  }
  if (
    trip.requesterId !== user.id &&
    !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
  ) {
    throw new ServiceError("You can only request advances on your own trips.");
  }

  const advance = await db.advance.create({
    data: { tripId, requesterId: user.id, amount, currency, note },
  });

  const deciders = await db.user.findMany({
    where: {
      orgId: user.orgId,
      role: { in: ["ADMIN", "TRAVEL_MANAGER"] },
      id: { not: user.id },
      isActive: true,
    },
    select: { id: true },
  });
  await notify(
    user.orgId,
    deciders.map((d) => d.id),
    "ADVANCE_REQUESTED",
    `${user.name} requested a ${currency} ${Math.round(amount).toLocaleString()} advance for the trip to ${trip.destinationCity}.`,
    trip.id
  );
  return advance;
}

export async function decideAdvance(
  user: User,
  advanceId: string,
  decision: "APPROVED" | "REJECTED" | "PAID"
) {
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    throw new ServiceError("Only admins and travel managers can manage advances.");
  }
  const advance = await db.advance.findFirst({
    where: { id: advanceId, trip: { orgId: user.orgId } },
    include: { trip: true },
  });
  if (!advance) throw new ServiceError("Advance not found.");

  const valid =
    (advance.status === "REQUESTED" && (decision === "APPROVED" || decision === "REJECTED")) ||
    (advance.status === "APPROVED" && decision === "PAID");
  if (!valid) {
    throw new ServiceError(`Cannot mark a ${advance.status.toLowerCase()} advance as ${decision.toLowerCase()}.`);
  }

  const updated = await db.advance.update({
    where: { id: advanceId },
    data: { status: decision, decidedById: user.id },
  });

  audit(
    user.orgId,
    { id: user.id, name: user.name },
    `ADVANCE_${decision}`,
    `${advance.currency} ${Math.round(advance.amount).toLocaleString()} advance for trip to ${advance.trip.destinationCity}`
  );

  if (decision === "PAID") {
    const recipient = await db.user.findUnique({ where: { id: advance.requesterId } });
    if (recipient) {
      const payout = await executePayout(updated, recipient);
      audit(
        user.orgId,
        { id: user.id, name: user.name },
        "PAYOUT_" + payout.status,
        `${payout.provider}${payout.reference ? ` · ${payout.reference}` : ""}${payout.error ? ` · ${payout.error}` : ""}`
      );
    }
  }

  const msg =
    decision === "APPROVED"
      ? `Your ${advance.currency} ${Math.round(advance.amount).toLocaleString()} advance for ${advance.trip.destinationCity} was approved.`
      : decision === "PAID"
        ? `Your advance for ${advance.trip.destinationCity} has been paid out.`
        : `Your advance request for ${advance.trip.destinationCity} was declined.`;
  await notify(
    user.orgId,
    [advance.requesterId],
    decision === "REJECTED" ? "ADVANCE_REJECTED" : "ADVANCE_APPROVED",
    msg,
    advance.tripId
  );
  return updated;
}
