"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { assertCanManageTeam, createMember } from "@/lib/services/team";
import { ServiceError } from "@/lib/services/trips";

export type FormState = { error?: string; success?: string } | undefined;

export async function addTeamMember(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();

  const name = String(formData.get("name") ?? "").trim();
  const passportExpiryRaw = String(formData.get("passportExpiry") ?? "");

  try {
    assertCanManageTeam(user);
    const password = String(formData.get("password") ?? "");
    await createMember(
      user.orgId,
      {
        name,
        email: String(formData.get("email") ?? "").trim().toLowerCase(),
        role: String(formData.get("role") ?? "TRAVELLER"),
        grade: String(formData.get("grade") ?? "").trim() || null,
        payoutMethod: String(formData.get("payoutMethod") ?? "BANK_TRANSFER"),
        payoutPhone: String(formData.get("payoutPhone") ?? "").trim() || null,
        passportExpiry: passportExpiryRaw ? new Date(passportExpiryRaw) : null,
        passportCountry: String(formData.get("passportCountry") ?? "") || null,
        departmentId: String(formData.get("departmentId") ?? "") || null,
        managerId: String(formData.get("managerId") ?? "") || null,
        password: password || undefined,
      },
      { id: user.id, name: user.name }
    );
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }

  revalidatePath("/team");
  const invited = !String(formData.get("password") ?? "");
  return {
    success: invited
      ? name + " added — an email invitation with a set-password link has been queued."
      : name + " added to the team.",
  };
}
