"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export type FormState = { error?: string; success?: string } | undefined;

const CATEGORIES = [
  "FLIGHT",
  "ACCOMMODATION",
  "GROUND_TRANSPORT",
  "MEALS",
  "VISA_FEES",
  "COMMUNICATION",
  "OTHER",
] as const;

export async function upsertGlMapping(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    return { error: "Only admins and travel managers can edit GL mappings." };
  }

  const category = String(formData.get("category") ?? "");
  const glAccount = String(formData.get("glAccount") ?? "").trim();
  const glDescription =
    String(formData.get("glDescription") ?? "").trim() || null;
  const rawDept = formData.get("departmentId");
  const departmentId =
    rawDept && String(rawDept) ? String(rawDept) : null;

  if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
    return { error: "Invalid category." };
  }
  if (!glAccount) {
    return { error: "GL account is required." };
  }

  if (departmentId) {
    const dept = await db.department.findFirst({
      where: { id: departmentId, orgId: user.orgId },
    });
    if (!dept) return { error: "Department not found." };
  }

  const categoryEnum = category as (typeof CATEGORIES)[number];

  const existing = await db.glMapping.findFirst({
    where: { orgId: user.orgId, category: categoryEnum, departmentId: departmentId ?? null },
  });

  if (existing) {
    await db.glMapping.update({
      where: { id: existing.id },
      data: { glAccount, glDescription },
    });
  } else {
    await db.glMapping.create({
      data: {
        orgId: user.orgId,
        category: categoryEnum,
        glAccount,
        glDescription,
        departmentId,
      },
    });
  }

  revalidatePath("/policy");
  return { success: `GL mapping saved for ${category}.` };
}

export async function deleteGlMapping(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    return { error: "Only admins and travel managers can edit GL mappings." };
  }

  const id = String(formData.get("mappingId") ?? "");
  await db.glMapping.deleteMany({ where: { id, orgId: user.orgId } });

  revalidatePath("/policy");
  return { success: "GL mapping removed." };
}