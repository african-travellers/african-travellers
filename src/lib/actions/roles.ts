"use server";

import { revalidatePath } from "next/cache";
import { requireUser, hasPermission } from "@/lib/session";
import {
  assignRole,
  createRole,
  deleteRole,
  updateRole,
  ServiceError,
} from "@/lib/services/roles";

export const PERMISSIONS = [
  { key: "trips.read", label: "View trips" },
  { key: "trips.create", label: "Create trip requests" },
  { key: "trips.approve", label: "Approve trips" },
  { key: "trips.complete", label: "Complete trips" },
  { key: "expense.manage", label: "Manage own expenses" },
  { key: "expense.report.manage", label: "Manage expense reports" },
  { key: "user.manage", label: "Manage users" },
  { key: "policy.edit", label: "Edit travel policy" },
  { key: "payments.execute", label: "Execute payments" },
  { key: "audit.read", label: "Read audit log" },
  { key: "team.manage", label: "Manage team" },
  { key: "settings.read", label: "Read settings" },
] as const;

export type RoleFormState = { error?: string } | undefined;

export async function saveRole(
  _prev: RoleFormState,
  formData: FormData
): Promise<RoleFormState> {
  const user = await requireUser();
  if (!hasPermission(user, "team.manage")) return { error: "Permission denied." };

  const roleId = String(formData.get("roleId") ?? "").trim();
  const permissions: string[] = formData.getAll("permission").map(String);

  try {
    const input = {
      name: String(formData.get("name") ?? "").trim(),
      permissions,
    };
    if (roleId) await updateRole(user, roleId, input);
    else await createRole(user, input);
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }

  revalidatePath("/settings/roles");
  return undefined;
}

export async function destroyRole(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!hasPermission(user, "team.manage")) return;
  await deleteRole(user, String(formData.get("roleId") ?? ""));
  revalidatePath("/settings/roles");
}

export async function setMemberRole(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!hasPermission(user, "user.manage")) return;
  const userId = String(formData.get("userId") ?? "");
  const customRoleId = String(formData.get("customRoleId") ?? "") || null;
  await assignRole(user, userId, customRoleId);
  revalidatePath("/settings/roles");
}