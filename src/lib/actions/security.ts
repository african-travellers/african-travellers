"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { audit } from "@/lib/services/audit";
import { generateSecret, verifyTotp } from "@/lib/services/totp";

export type FormState =
  | { error?: string; success?: string; pendingSecret?: string }
  | undefined;

/** Step 1: mint a secret for the user to add to their authenticator app. */
export async function beginMfaEnrolment(): Promise<FormState> {
  await requireUser();
  return { pendingSecret: generateSecret() };
}

/** Step 2: verify a code against the pending secret, then persist it. */
export async function confirmMfa(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const secret = String(formData.get("secret") ?? "");
  const code = String(formData.get("code") ?? "");

  if (!secret || !verifyTotp(secret, code)) {
    return {
      pendingSecret: secret,
      error: "That code didn't match — check your authenticator app and try again.",
    };
  }

  await db.user.update({ where: { id: user.id }, data: { mfaSecret: secret } });
  audit(user.orgId, { id: user.id, name: user.name }, "MFA_ENABLED", "TOTP enrolled");
  revalidatePath("/security");
  return { success: "Two-factor authentication is now on." };
}

export async function disableMfa(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const code = String(formData.get("code") ?? "");

  const current = await db.user.findUnique({ where: { id: user.id } });
  if (!current?.mfaSecret) return { error: "MFA is not enabled." };
  if (!verifyTotp(current.mfaSecret, code)) {
    return { error: "Enter a current authenticator code to turn MFA off." };
  }

  await db.user.update({ where: { id: user.id }, data: { mfaSecret: null } });
  audit(user.orgId, { id: user.id, name: user.name }, "MFA_DISABLED", "TOTP removed");
  revalidatePath("/security");
  return { success: "Two-factor authentication is off." };
}
