"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { ServiceError } from "@/lib/services/trips";
import { importMembersCsv, type ImportResult } from "@/lib/services/import";

export type ImportFormState = { error?: string; result?: ImportResult } | undefined;

export async function importTeamMembers(
  _prev: ImportFormState,
  formData: FormData
): Promise<ImportFormState> {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    return { error: "Only admins and travel managers can import members." };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a CSV file to import." };
  }
  if (file.size > 1024 * 1024) {
    return { error: "File is too large (max 1 MB)." };
  }

  const raw = await file.text();
  try {
    const result = await importMembersCsv(user.orgId, user, raw);
    revalidatePath("/team");
    if (result.created === 0) {
      return { result, error: "No members were imported — fix the row errors below." };
    }
    return { result };
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }
}