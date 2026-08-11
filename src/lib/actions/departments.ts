"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { audit } from "@/lib/services/audit";

export type FormState = { error?: string; success?: string } | undefined;

export async function addDepartment(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    return { error: "Only admins and travel managers can manage departments." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const glCode = String(formData.get("glCode") ?? "").trim() || null;
  const budgetRaw = Number(formData.get("monthlyBudget"));
  const monthlyBudget = isNaN(budgetRaw) || budgetRaw <= 0 ? null : Math.round(budgetRaw);
  if (!name) return { error: "Department name is required." };

  const existing = await db.department.findUnique({
    where: { orgId_name: { orgId: user.orgId, name } },
  });
  if (existing) return { error: "A department with this name already exists." };

  await db.department.create({
    data: { orgId: user.orgId, name, glCode, monthlyBudget },
  });
  audit(user.orgId, { id: user.id, name: user.name }, "DEPARTMENT_ADDED", name);
  revalidatePath("/policy");
  revalidatePath("/team");
  return { success: `${name} added.` };
}

export async function deleteDepartment(formData: FormData) {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    throw new Error("Not authorized.");
  }
  const id = String(formData.get("departmentId") ?? "");
  const dept = await db.department.findFirst({
    where: { id, orgId: user.orgId },
  });
  if (!dept) throw new Error("Department not found.");
  await db.department.delete({ where: { id } });
  audit(user.orgId, { id: user.id, name: user.name }, "DEPARTMENT_REMOVED", dept.name);
  revalidatePath("/policy");
  revalidatePath("/team");
}
