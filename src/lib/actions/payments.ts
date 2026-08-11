"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { ServiceError } from "@/lib/services/trips";
import {
  listPayments,
  paymentsKpis,
  retryAdvancePayout,
  markPayoutManual,
  voidPayout,
} from "@/lib/services/payments";
import {
  retryReimbursement,
  markReimbursementManual,
} from "@/lib/services/expense-reports";
import { audit } from "@/lib/services/audit";
import { issueCard, setCardStatus, closeCard } from "@/lib/services/cards";

export type FormState = { error?: string } | undefined;

export async function loadPaymentsDashboard(query: { status?: string; provider?: string }) {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    throw new ServiceError("Only admins and travel managers can view payments.");
  }
  const [rows, kpis] = await Promise.all([
    listPayments(user.orgId, query),
    paymentsKpis(user.orgId),
  ]);
  return { rows, kpis, filters: query };
}

export async function retryPayoutAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) throw new ServiceError("Denied.");
  const id = String(formData.get("id") ?? "");
  const advanceId = String(formData.get("advanceId") ?? "");
  const result = await retryAdvancePayout({ id, advanceId });
  if ("error" in result && result.error) return;
  audit(user.orgId, { id: user.id, name: user.name }, "PAYOUT_RETRIED", `Payout ${id.slice(0, 8)}`);
  revalidatePath("/payments");
  return undefined;
}

export async function retryReimbursementAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) throw new ServiceError("Denied.");
  const id = String(formData.get("id") ?? "");
  const result = await retryReimbursement(id);
  if ("error" in result && result.error) return;
  audit(user.orgId, { id: user.id, name: user.name }, "REIMBURSEMENT_RETRIED", `Reimbursement ${id.slice(0, 8)}`);
  revalidatePath("/payments");
  return undefined;
}

export async function markPayoutManualAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) throw new ServiceError("Denied.");
  const id = String(formData.get("id") ?? "");
  await markPayoutManual(id, user.orgId);
  audit(user.orgId, { id: user.id, name: user.name }, "PAYOUT_MARKED_MANUAL", `Payout ${id.slice(0, 8)}`);
  revalidatePath("/payments");
  return undefined;
}

export async function markReimbursementManualAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) throw new ServiceError("Denied.");
  const id = String(formData.get("id") ?? "");
  await markReimbursementManual(id);
  audit(user.orgId, { id: user.id, name: user.name }, "REIMBURSEMENT_MARKED_MANUAL", `Reimbursement ${id.slice(0, 8)}`);
  revalidatePath("/payments");
  return undefined;
}

export async function voidPayoutAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) throw new ServiceError("Denied.");
  const id = String(formData.get("id") ?? "");
  await voidPayout(id, user.orgId);
  audit(user.orgId, { id: user.id, name: user.name }, "PAYOUT_VOIDED", `Payout ${id.slice(0, 8)}`);
  revalidatePath("/payments");
  return undefined;
}

export async function issueCardAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) throw new ServiceError("Denied.");
  const userId = String(formData.get("userId") ?? "");
  const spendLimitRaw = formData.get("spendLimit");
  const spendLimit = spendLimitRaw ? Number(spendLimitRaw) : null;
  const expiresRaw = formData.get("expiresAt");
  try {
    await issueCard(user.orgId, userId, {
      provider: "STUB",
      spendLimit: spendLimit ? spendLimit : null,
      expiresAt: expiresRaw ? new Date(String(expiresRaw)) : null,
    });
  } catch (e) { return;
  }
  audit(user.orgId, { id: user.id, name: user.name }, "CARD_ISSUED", `Virtual card for ${userId.slice(0, 8)}`);
  revalidatePath("/payments");
  return undefined;
}

export async function cardStatusAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) throw new ServiceError("Denied.");
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!["ACTIVE", "FROZEN", "CLOSED"].includes(status)) return;
  try {
    if (status === "CLOSED") {
      await closeCard(user.orgId, id);
    } else {
      await setCardStatus(user.orgId, id, status as "ACTIVE" | "FROZEN");
    }
  } catch (e) { return;
  }
  audit(user.orgId, { id: user.id, name: user.name }, "CARD_STATUS", `Card ${id.slice(0, 8)} ${status}`);
  revalidatePath("/payments");
  return undefined;
}