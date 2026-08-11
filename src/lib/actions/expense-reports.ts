"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import {
  createReportForUser,
  decideReportForUser,
  reimburseReportForUser,
  ServiceError,
  setReportLineForUser,
  submitReportForUser,
} from "@/lib/services/expense-reports";

export async function createReport(formData: FormData) {
  const user = await requireUser();
  const tripId = String(formData.get("tripId") ?? "");

  try {
    const report = await createReportForUser(user, tripId);
    revalidatePath("/expense-reports");
    revalidatePath(`/trips/${tripId}`);
    redirect(`/expense-reports/${report.id}`);
  } catch (e) {
    if (e instanceof ServiceError) throw new Error(e.message);
    throw e;
  }
}

export async function setReportLine(formData: FormData) {
  const user = await requireUser();
  const reportId = String(formData.get("reportId") ?? "");
  const expenseId = String(formData.get("expenseId") ?? "");
  const include = formData.get("include") === "1";

  try {
    await setReportLineForUser(user, reportId, expenseId, include);
  } catch (e) {
    if (e instanceof ServiceError) throw new Error(e.message);
    throw e;
  }

  revalidatePath(`/expense-reports/${reportId}`);
}

export async function submitReport(formData: FormData) {
  const user = await requireUser();
  const reportId = String(formData.get("reportId") ?? "");

  try {
    await submitReportForUser(user, reportId);
  } catch (e) {
    if (e instanceof ServiceError) throw new Error(e.message);
    throw e;
  }

  revalidatePath("/expense-reports");
  revalidatePath(`/expense-reports/${reportId}`);
}

export async function decideReport(formData: FormData) {
  const user = await requireUser();
  const reportId = String(formData.get("reportId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const comment = String(formData.get("comment") ?? "").trim() || null;

  if (decision !== "APPROVED" && decision !== "REJECTED") {
    throw new Error("Invalid decision.");
  }

  await decideReportForUser(user, reportId, decision, comment);

  revalidatePath("/expense-reports");
  revalidatePath(`/expense-reports/${reportId}`);
}

export async function reimburseReport(formData: FormData) {
  const user = await requireUser();
  const reportId = String(formData.get("reportId") ?? "");

  try {
    await reimburseReportForUser(user, reportId);
  } catch (e) {
    if (e instanceof ServiceError) throw new Error(e.message);
    throw e;
  }

  revalidatePath("/expense-reports");
  revalidatePath(`/expense-reports/${reportId}`);
}