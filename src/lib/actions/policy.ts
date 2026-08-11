"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { saveUpload } from "@/lib/services/uploads";
import { ServiceError } from "@/lib/services/trips";

export type FormState = { error?: string; success?: string } | undefined;

export async function updatePolicy(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    return { error: "Only admins and travel managers can edit the policy." };
  }

  const autoApproveThreshold = Number(formData.get("autoApproveThreshold"));
  const approvalLevels = Number(formData.get("approvalLevels") ?? 1);
  const maxFlightCost = Number(formData.get("maxFlightCost"));
  const maxHotelPerNight = Number(formData.get("maxHotelPerNight"));
  const minAdvanceDays = Number(formData.get("minAdvanceDays"));
  const tier1 = Number(formData.get("tier1"));
  const tier2 = Number(formData.get("tier2"));
  const tier3 = Number(formData.get("tier3"));
  const taxFromReference = formData.get("taxFromReference") !== "off";
  const taxRecorded = formData.get("taxRecorded") !== "off";
  const checkInIntervalDays = Number(formData.get("checkInIntervalDays") ?? 1);
  const checkInGraceHours = Number(formData.get("checkInGraceHours") ?? 8);
  const requireInsurance = formData.get("requireInsurance") !== "off";
  const blockHighRiskDestinations =
    formData.get("blockHighRiskDestinations") !== "off";
  const managerApprovalRequired = formData.get("managerApprovalRequired") !== "off";

  const values = [
    autoApproveThreshold,
    maxFlightCost,
    maxHotelPerNight,
    minAdvanceDays,
    tier1,
    tier2,
    tier3,
  ];
  if (values.some((v) => isNaN(v) || v < 0)) {
    return { error: "All policy values must be non-negative numbers." };
  }
  if (![1, 2].includes(approvalLevels)) {
    return { error: "Approval levels must be 1 or 2." };
  }

  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0) {
    try {
      const logoPath = await saveUpload(logo, "logo");
      await db.organization.update({
        where: { id: user.orgId },
        data: { logoPath },
      });
    } catch (e) {
      if (e instanceof ServiceError) return { error: e.message };
      throw e;
    }
  }

  await db.$transaction([
    db.travelPolicy.update({
      where: { orgId: user.orgId },
      data: {
        autoApproveThreshold: Math.round(autoApproveThreshold),
        maxFlightCost: Math.round(maxFlightCost),
        maxHotelPerNight: Math.round(maxHotelPerNight),
        minAdvanceDays: Math.round(minAdvanceDays),
        approvalLevels,
        taxFromReference,
        taxRecorded,
        checkInIntervalDays: Math.max(1, Math.round(checkInIntervalDays)),
        checkInGraceHours: Math.max(1, Math.round(checkInGraceHours)),
        requireInsurance,
        blockHighRiskDestinations,
        managerApprovalRequired,
      },
    }),
    db.perDiemRate.upsert({
      where: { orgId_tier: { orgId: user.orgId, tier: 1 } },
      update: { dailyRate: Math.round(tier1) },
      create: { orgId: user.orgId, tier: 1, dailyRate: Math.round(tier1) },
    }),
    db.perDiemRate.upsert({
      where: { orgId_tier: { orgId: user.orgId, tier: 2 } },
      update: { dailyRate: Math.round(tier2) },
      create: { orgId: user.orgId, tier: 2, dailyRate: Math.round(tier2) },
    }),
    db.perDiemRate.upsert({
      where: { orgId_tier: { orgId: user.orgId, tier: 3 } },
      update: { dailyRate: Math.round(tier3) },
      create: { orgId: user.orgId, tier: 3, dailyRate: Math.round(tier3) },
    }),
  ]);

  revalidatePath("/policy");
  return { success: "Policy updated." };
}
