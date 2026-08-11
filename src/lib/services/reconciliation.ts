// Finance close-out: settle a completed trip's actual spend against paid advances.
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { convert } from "@/lib/fx";
import { audit } from "./audit";
import { notify } from "./notifications";
import { ServiceError } from "./trips";

export type Settlement = {
  actualSpend: number; // base currency
  advancesPaid: number; // base currency
  balance: number; // positive => reimburse employee; negative => employee owes
};

export function computeSettlement(
  base: string,
  expenses: { amount: number; currency: string }[],
  advances: { amount: number; currency: string; status: string }[]
): Settlement {
  const actualSpend = expenses.reduce(
    (sum, e) => sum + convert(e.amount, e.currency, base),
    0
  );
  const advancesPaid = advances
    .filter((a) => a.status === "PAID")
    .reduce((sum, a) => sum + convert(a.amount, a.currency, base), 0);
  return {
    actualSpend: Math.round(actualSpend),
    advancesPaid: Math.round(advancesPaid),
    balance: Math.round(actualSpend - advancesPaid),
  };
}

export type AttendeeSettlementRow = {
  attendeeId: string;
  name: string;
  spend: number; // base
  advances: number; // base, paid only
  balance: number; // spend - advances
  perDiem: number; // base entitlement
};

/**
 * Per-attendee settlement: split the trip's expenses/advances by attendeeId
 * (null = requester). Per-diem entitlement is attributed to every attendee by
 * nights × rate so each traveller has an accurate reimbursement line.
 */
export function computePerAttendeeSettlement(
  base: string,
  attendees: { id: string; userId: string; name: string }[],
  requesterId: string,
  expenses: {
    amount: number;
    currency: string;
    attendeeId?: string | null;
    tripId: string;
  }[],
  advances: {
    amount: number;
    currency: string;
    status: string;
    attendeeId?: string | null;
    tripId: string;
  }[],
  perDiemEntitlementPerAttendee: number
): AttendeeSettlementRow[] {
  // Requester's attendee id is the one matching requesterId.
  return attendees.map((att) => {
    const isRequester = att.userId === requesterId;
    const myExpenses = expenses.filter(
      (e) => (e.attendeeId ?? null) === (isRequester ? null : att.id)
    );
    const myAdvances = advances.filter(
      (a) =>
        a.status === "PAID" &&
        (a.attendeeId ?? null) === (isRequester ? null : att.id)
    );
    const spend = Math.round(
      myExpenses.reduce((sum, e) => sum + convert(e.amount, e.currency, base), 0)
    );
    const adv = Math.round(
      myAdvances.reduce((sum, a) => sum + convert(a.amount, a.currency, base), 0)
    );
    return {
      attendeeId: att.id,
      name: att.name,
      spend,
      advances: adv,
      balance: spend - adv,
      perDiem: perDiemEntitlementPerAttendee,
    };
  });
}

export async function reconcileTrip(user: User, tripId: string) {
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    throw new ServiceError("Only admins and travel managers can reconcile trips.");
  }
  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId },
    include: { advances: true, report: { include: { reimbursements: true } } },
  });
  if (!trip) throw new ServiceError("Trip not found.");
  if (trip.status !== "COMPLETED") {
    throw new ServiceError("Only completed trips can be reconciled.");
  }
  if (trip.reconciledAt) throw new ServiceError("Trip is already reconciled.");
  if (trip.advances.some((a) => a.status === "REQUESTED" || a.status === "APPROVED")) {
    throw new ServiceError(
      "Settle outstanding advances (pay or decline them) before reconciling."
    );
  }
  // Reimbursement close-out is codependent: a report awaiting payout resolution
  // may not be reconciled under it. PENDING/FAILED rows keep the door shut.
  const unresolvedReimbursements = trip.report
    ? trip.report.reimbursements.filter((reim) => reim.status === "PENDING" || reim.status === "FAILED")
    : [];
  if (unresolvedReimbursements.length > 0) {
    throw new ServiceError(
      "Resolve pending expense-report reimbursements (retry, mark manual, or void) before reconciling."
    );
  }

  const updated = await db.trip.update({
    where: { id: tripId },
    data: { reconciledAt: new Date() },
  });
  audit(
    user.orgId,
    { id: user.id, name: user.name },
    "TRIP_RECONCILED",
    `${trip.originCity} → ${trip.destinationCity}`
  );

  await notify(
    user.orgId,
    [trip.requesterId],
    "TRIP_SUBMITTED",
    `Your trip to ${trip.destinationCity} has been reconciled by finance — expense records are now final.`,
    trip.id
  );
  return updated;
}
