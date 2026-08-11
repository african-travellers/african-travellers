// Expense report business logic shared by Server Actions (web UI) and API routes (desktop).
// Lifecycle: DRAFT -> SUBMITTED -> APPROVED | REJECTED -> REIMBURSED (from APPROVED only).
import type { Expense, ExpenseReport, Organization, Reimbursement, Trip, User } from "@prisma/client";
import { db } from "@/lib/db";
import { convert } from "@/lib/fx";
import { tripNights } from "@/lib/policy";
import { audit } from "./audit";
import { approverIds, notify } from "./notifications";
import { chargePayout } from "./payouts";

export class ServiceError extends Error {}

export type ReportLine = Pick<Expense, "id" | "category" | "amount" | "currency" | "convertedAmount" | "note" | "receiptPath">;

export type ReportSummary = {
  totalAmount: number; // base currency, sum of included expense lines
  perDiemEntitlement: number; // base currency
  advancesPaid: number; // base currency
  balance: number; // per-diem + advances - spend; >0 owed to traveller
};

/** Live settlement math used while DRAFT and frozen at submit. */
export function computeReportSummary(
  base: string,
  nights: number,
  perDiemDailyRate: number,
  lines: { amount: number; currency: string }[],
  advances: { amount: number; currency: string; status: string }[]
): ReportSummary {
  const totalAmount = lines.reduce((sum, l) => sum + convert(l.amount, l.currency, base), 0);
  const perDiemEntitlement = nights * perDiemDailyRate;
  const advancesPaid = advances
    .filter((a) => a.status === "PAID")
    .reduce((sum, a) => sum + convert(a.amount, a.currency, base), 0);
  return {
    totalAmount: Math.round(totalAmount),
    perDiemEntitlement: Math.round(perDiemEntitlement),
    advancesPaid: Math.round(advancesPaid),
    balance: Math.round(perDiemEntitlement + advancesPaid - totalAmount),
  };
}

/** Report-level policy flags, mirroring Trip.policyFlags semantics. */
export function evaluateReport(base: string, summary: ReportSummary, lines: ReportLine[]): string[] {
  const flags: string[] = [];
  const meals = lines
    .filter((l) => l.category === "MEALS")
    .reduce((sum, l) => sum + (l.convertedAmount ?? convert(l.amount, l.currency, base)), 0);
  if (meals > summary.perDiemEntitlement) {
    flags.push(
      `Meals ${Math.round(meals)} ${base} exceed per-diem entitlement of ${summary.perDiemEntitlement} ${base}`
    );
  }
  const missingReceipts = lines.filter((l) => !l.receiptPath).length;
  if (missingReceipts > 0) {
    flags.push(`${missingReceipts} line(s) missing receipts`);
  }
  const missingNotes = lines.filter((l) => !l.note).length;
  if (missingNotes > 0) {
    flags.push(`${missingNotes} line(s) missing notes`);
  }
  return flags;
}

type ReportWith = ExpenseReport & {
  trip: Trip;
  requester: User;
  expenses: ReportLine[];
  reimbursements: Reimbursement[];
};

async function loadReport(user: { orgId: string }, reportId: string): Promise<ReportWith> {
  const report = await db.expenseReport.findFirst({
    where: { id: reportId, orgId: user.orgId },
    include: { trip: true, requester: true, expenses: true, reimbursements: { orderBy: { createdAt: "desc" } } },
  });
  if (!report) throw new ServiceError("Expense report not found.");
  return report as ReportWith;
}

async function buildSummary(report: ReportWith): Promise<ReportSummary> {
  const org = await db.organization.findUniqueOrThrow({ where: { id: report.orgId } });
  const rate = await db.perDiemRate.findUnique({
    where: { orgId_tier: { orgId: report.orgId, tier: report.trip.destinationTier } },
  });
  const advances = await db.advance.findMany({ where: { tripId: report.tripId } });
  return computeReportSummary(
    org.baseCurrency,
    tripNights(report.trip.startDate, report.trip.endDate),
    rate?.dailyRate ?? 0,
    report.expenses,
    advances
  );
}

/**
 * Start a DRAFT expense report for a trip. A trip can own at most one report;
 * existing reports are only reusable while DRAFT (a REJECTED report may be
 * replaced by deleting it first).
 */
export async function createReportForUser(
  user: User,
  tripId: string
): Promise<ExpenseReport> {
  const trip = await db.trip.findFirst({ where: { id: tripId, orgId: user.orgId } });
  if (!trip) throw new ServiceError("Trip not found.");
  if (trip.requesterId !== user.id && !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    throw new ServiceError("You can only create expense reports for your own trips.");
  }

  const existing = await db.expenseReport.findUnique({ where: { tripId } });
  if (existing && existing.status !== "DRAFT") {
    throw new ServiceError("This trip already has a submitted expense report.");
  }
  if (existing && existing.status === "DRAFT") {
    return existing;
  }

  // Auto-bundle unallocated expenses of the trip.
  const created = await db.expenseReport.create({
    data: {
      orgId: user.orgId,
      tripId,
      requesterId: trip.requesterId,
      currency: trip.currency,
      status: "DRAFT",
    },
  });
  await db.expense.updateMany({
    where: { tripId, reportId: null },
    data: { reportId: created.id },
  });

  return created;
}

/** Attach or detach a trip expense to/from a DRAFT report. */
export async function setReportLineForUser(
  user: User,
  reportId: string,
  expenseId: string,
  include: boolean
): Promise<ReportWith> {
  const report = await loadReport(user, reportId);
  if (report.status !== "DRAFT") throw new ServiceError("Only draft reports can be edited.");
  if (report.requesterId !== user.id && !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    throw new ServiceError("Not authorized.");
  }

  const expense = await db.expense.findFirst({
    where: { id: expenseId, tripId: report.tripId },
  });
  if (!expense) throw new ServiceError("Expense not found on this trip.");

  await db.expense.update({
    where: { id: expenseId },
    data: { reportId: include ? report.id : null },
  });

  return loadReport(user, reportId);
}

/** Freeze the report as SUBMITTED with snapshot totals + policy flags. */
export async function submitReportForUser(
  user: User,
  reportId: string
): Promise<ExpenseReport> {
  const report = await loadReport(user, reportId);
  if (report.status !== "DRAFT") throw new ServiceError("Only draft reports can be submitted.");
  if (report.requesterId !== user.id && !["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    throw new ServiceError("Not authorized.");
  }
  if (report.expenses.length === 0) {
    throw new ServiceError("Add at least one expense before submitting.");
  }

  const org = await db.organization.findUniqueOrThrow({ where: { id: report.orgId } });
  const summary = await buildSummary(report);
  const base = org.baseCurrency;
  const flags = evaluateReport(base, summary, report.expenses);

  const updated = await db.expenseReport.update({
    where: { id: reportId },
    data: {
      status: "SUBMITTED",
      submittedAt: new Date(),
      totalAmount: summary.totalAmount,
      perDiemEntitlement: summary.perDiemEntitlement,
      advancesPaid: summary.advancesPaid,
      balance: summary.balance,
      currency: base,
      policyFlags: flags.join("\n"),
    },
  });

  await notify(
    report.orgId,
    await approverIds(report.orgId, user.id),
    "EXPENSE_REPORT_SUBMITTED",
    `${user.name} submitted an expense report (${summary.totalAmount} ${base}) for ${report.trip.destinationCity} — pending approval.`,
    report.tripId
  );
  audit(
    report.orgId,
    { id: user.id, name: user.name },
    "EXPENSE_REPORT_SUBMITTED",
    `${report.trip.originCity} → ${report.trip.destinationCity}, ${summary.totalAmount} ${base}`
  );

  return updated;
}

/** Approve or reject a SUBMITTED report (ADMIN / TRAVEL_MANAGER / APPROVER, not the requester). */
export async function decideReportForUser(
  user: User,
  reportId: string,
  decision: "APPROVED" | "REJECTED",
  comment: string | null
): Promise<ExpenseReport> {
  if (!["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role)) {
    throw new ServiceError("Not authorized to decide expense reports.");
  }
  const report = await loadReport(user, reportId);
  if (report.status !== "SUBMITTED") {
    throw new ServiceError("Report is not awaiting approval.");
  }
  if (report.requesterId === user.id) {
    throw new ServiceError("You cannot decide your own expense report.");
  }

  await db.expenseReport.update({
    where: { id: reportId },
    data: {
      status: decision,
      decidedById: user.id,
      decidedAt: new Date(),
      decisionNote: comment,
    },
  });

  await notify(
    report.orgId,
    [report.requesterId],
    decision === "APPROVED" ? "EXPENSE_REPORT_APPROVED" : "EXPENSE_REPORT_REJECTED",
    decision === "APPROVED"
      ? `Your expense report for ${report.trip.destinationCity} was approved by ${user.name}.`
      : `Your expense report for ${report.trip.destinationCity} was rejected by ${user.name}${comment ? `: "${comment}"` : "."}`,
    report.tripId
  );
  audit(
    report.orgId,
    { id: user.id, name: user.name },
    `EXPENSE_REPORT_${decision}`,
    `${report.trip.originCity} → ${report.trip.destinationCity} (${report.totalAmount} ${report.currency})${comment ? ` — "${comment}"` : ""}`
  );

  return db.expenseReport.findUniqueOrThrow({ where: { id: reportId } });
}

/** Finance close-out: record the reimbursement for an APPROVED report balance. */
export async function reimburseReportForUser(
  user: User,
  reportId: string
): Promise<ExpenseReport> {
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    throw new ServiceError("Only admins and travel managers can reimburse reports.");
  }
  const report = await loadReport(user, reportId);
  if (report.status !== "APPROVED") {
    throw new ServiceError("Only approved expense reports can be reimbursed.");
  }
  if (report.reimbursedAt) {
    throw new ServiceError("Report is already reimbursed.");
  }

  const org = await db.organization.findUniqueOrThrow({ where: { id: report.orgId } });
  const amount = Math.max(0, report.balance);
  const base = report.currency || org.baseCurrency;

  // Settle the traveller via their payout provider (M-Pesa/MTN/MANUAL).
  const recipient = await db.user.findUnique({
    where: { id: report.requesterId },
  });
  if (!recipient) throw new ServiceError("Report owner not found.");

  const result =
    amount <= 0
      ? { ok: true as const, provider: "MANUAL", status: "MANUAL" as const }
      : await chargePayout(recipient.payoutMethod, {
          amount: Math.round(amount),
          currency: base,
          phone: recipient.payoutPhone ?? "",
          reference: `reim:${reportId}:1`,
          metadata: { purpose: `Expense report ${reportId.slice(-8)}`, payeeNote: "African Travellers reimbursement" },
        });

  const reimbursement = await db.reimbursement.create({
    data: {
      reportId,
      amount,
      currency: base,
      provider: result.provider,
      status: result.status,
      reference: result.reference ?? null,
      error: result.error ?? null,
    },
  });

  const settled = result.status === "SENT" || result.status === "MANUAL";
  if (!settled) {
    // Keep the report APPROVED so finance can retry or override.
    await notify(
      report.orgId,
      [report.requesterId],
      "EXPENSE_REPORT_REJECTED",
      `Your ${result.provider} reimbursement for ${report.trip.destinationCity} failed (${result.error ?? "provider error"}). Finance has been notified to retry.`,
      report.tripId
    );
    return report;
  }

  const reference = reimbursement.reference ?? `REIM-${Date.now().toString(36).toUpperCase()}`;
  await db.expenseReport.update({
    where: { id: reportId },
    data: {
      status: "REIMBURSED",
      reimbursedAt: new Date(),
      reimbursementReference: reference,
    },
  });

  const message =
    report.balance >= 0
      ? `Your expense report for ${report.trip.destinationCity} was reimbursed (${amount} ${base}, via ${result.provider}).`
      : `Your expense report for ${report.trip.destinationCity} settled with a balance owed of ${-report.balance} ${base}.`;
  await notify(
    report.orgId,
    [report.requesterId],
    "EXPENSE_REPORT_REIMBURSED",
    message,
    report.tripId
  );
  audit(
    report.orgId,
    { id: user.id, name: user.name },
    "EXPENSE_REPORT_REIMBURSED",
    `${report.trip.originCity} → ${report.trip.destinationCity}, ${amount} ${base} via ${result.provider}`
  );

  return db.expenseReport.findUniqueOrThrow({ where: { id: reportId } });
}

/** Retry a FAILED reimbursement (new idempotency key per attempt). */
export async function retryReimbursement(reimbursementId: string) {
  const reim = await db.reimbursement.findUnique({
    where: { id: reimbursementId },
    include: { report: { include: { org: true, requester: true } } },
  });
  if (!reim || reim.status !== "FAILED") {
    return { status: "FAILED", error: "Reimbursement not found or not failed." };
  }
  const attempts = await db.reimbursement.count({ where: { reportId: reim.reportId } });
  const result = await chargePayout(reim.report.requester.payoutMethod, {
    amount: Math.round(reim.amount),
    currency: reim.currency,
    phone: reim.report.requester.payoutPhone ?? "",
    reference: `reim:${reim.reportId}:${attempts + 1}`,
    metadata: { purpose: `Expense report ${reim.reportId.slice(-8)} (retry)` },
  });
  return db.reimbursement.update({
    where: { id: reimbursementId },
    data: {
      provider: result.provider,
      status: result.status,
      reference: result.reference ?? null,
      error: result.error ?? null,
    },
  });
}

export async function markReimbursementManual(reimbursementId: string) {
  return db.reimbursement.updateMany({
    where: { id: reimbursementId, status: "FAILED" },
    data: { status: "MANUAL", provider: "MANUAL", error: null, reference: `Manual override ${new Date().toISOString().slice(0, 10)}` },
  });
}

export type ReportListItem = ExpenseReport & {
  trip: Pick<Trip, "id" | "originCity" | "destinationCity" | "destinationCountry" | "status">;
  requester: Pick<User, "id" | "name">;
  _count?: { expenses: number };
};

export async function listReportsForUser(
  user: User,
  opts: { mineOnly?: boolean; status?: string } = {}
): Promise<ReportListItem[]> {
  const where: any = { orgId: user.orgId };
  if (opts.mineOnly) where.requesterId = user.id;
  if (opts.status) {
    if (opts.status === "PENDING") where.status = "SUBMITTED";
    else if (opts.status === "CLOSED") where.status = { in: ["APPROVED", "REJECTED", "REIMBURSED"] };
    else where.status = opts.status as any;
  }
  if (!["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role) && !opts.mineOnly) {
    where.requesterId = user.id;
  }
  return db.expenseReport.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: {
      trip: { select: { id: true, originCity: true, destinationCity: true, destinationCountry: true, status: true } },
      requester: { select: { id: true, name: true } },
      _count: { select: { expenses: true } },
    },
  }) as Promise<ReportListItem[]>;
}

export async function reportByIdForUser(user: User, reportId: string): Promise<ReportWith> {
  return loadReport(user, reportId);
}