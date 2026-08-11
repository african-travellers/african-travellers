"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, destroySession } from "@/lib/session";
import { audit } from "@/lib/services/audit";
import { consumeToken, sendResetEmail } from "@/lib/services/tokens";
import { verifyTotp } from "@/lib/services/totp";
import { ServiceError } from "@/lib/services/trips";

export type FormState = { error?: string; mfa?: boolean; success?: string } | undefined;

export async function signup(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const orgName = String(formData.get("orgName") ?? "").trim();
  const country = String(formData.get("country") ?? "");
  const baseCurrency = String(formData.get("baseCurrency") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!orgName || !country || !baseCurrency || !name || !email || !password) {
    return { error: "All fields are required." };
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    return { error: "An account with this email already exists." };
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const org = await db.organization.create({
    data: {
      name: orgName,
      country,
      baseCurrency,
      policy: {
        create: {
          autoApproveThreshold: 500,
          maxFlightCost: 1500,
          maxHotelPerNight: 200,
          minAdvanceDays: 3,
        },
      },
      perDiemRates: {
        create: [
          { tier: 1, dailyRate: 150 },
          { tier: 2, dailyRate: 100 },
          { tier: 3, dailyRate: 60 },
        ],
      },
      users: {
        create: { email, passwordHash, name, role: "ADMIN" },
      },
    },
    include: { users: true },
  });

  const admin = org.users[0];
  await createSession({ userId: admin.id, orgId: org.id, role: admin.role });
  redirect("/dashboard");
}

export async function login(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const mfaCode = String(formData.get("mfaCode") ?? "").trim();

  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    return { error: "Invalid email or password." };
  }

  if (user.mfaSecret) {
    if (!mfaCode) return { mfa: true };
    if (!verifyTotp(user.mfaSecret, mfaCode)) {
      return { mfa: true, error: "Invalid authenticator code." };
    }
  }

  audit(user.orgId, { id: user.id, name: user.name }, "LOGIN", "Web sign-in");
  await createSession({ userId: user.id, orgId: user.orgId, role: user.role });
  redirect("/dashboard");
}

export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email } });
  // Same response either way — don't leak which emails exist.
  if (user && user.isActive) {
    await sendResetEmail(user.orgId, user.email, user.id);
  }
  return {
    success: "If that email has an account, a reset link is on its way.",
  };
}

export async function resetPassword(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  let userId: string;
  try {
    const row = await consumeToken(token);
    userId = row.userId;
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    throw e;
  }

  const user = await db.user.update({
    where: { id: userId },
    data: { passwordHash: await bcrypt.hash(password, 10) },
  });
  audit(user.orgId, { id: user.id, name: user.name }, "PASSWORD_RESET", "Via emailed link");
  await createSession({ userId: user.id, orgId: user.orgId, role: user.role });
  redirect("/dashboard");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
