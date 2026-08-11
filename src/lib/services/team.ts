// Team-member management shared by the team Server Action and the users API.
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { audit } from "./audit";
import { sendInviteEmail } from "./tokens";
import { ServiceError } from "./trips";

export const ROLES = ["ADMIN", "TRAVEL_MANAGER", "APPROVER", "TRAVELLER"] as const;
export const PAYOUT_METHODS = [
  "BANK_TRANSFER",
  "MPESA",
  "MTN_MOMO",
  "AIRTEL_MONEY",
] as const;

export type MemberInput = {
  name: string;
  email: string;
  role: string;
  grade?: string | null;
  payoutMethod: string;
  payoutPhone?: string | null;
  passportExpiry?: Date | null;
  passportCountry?: string | null;
  departmentId?: string | null;
  managerId?: string | null;
  // Optional: when omitted, the member receives an email invitation with a
  // set-password link instead of a shared temporary password.
  password?: string;
};

export function assertCanManageTeam(user: { role: string }) {
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) {
    throw new ServiceError("Only admins and travel managers can manage team members.");
  }
}

export async function createMember(
  orgId: string,
  input: MemberInput,
  inviter?: { id: string; name: string }
) {
  if (!input.name || !input.email) {
    throw new ServiceError("Name and email are required.");
  }
  if (input.password && input.password.length < 8) {
    throw new ServiceError("Password must be at least 8 characters.");
  }
  if (!ROLES.includes(input.role as (typeof ROLES)[number])) {
    throw new ServiceError("Invalid role.");
  }
  if (!PAYOUT_METHODS.includes(input.payoutMethod as (typeof PAYOUT_METHODS)[number])) {
    throw new ServiceError("Invalid payout method.");
  }

  const existing = await db.user.findUnique({ where: { email: input.email } });
  if (existing) throw new ServiceError("A user with this email already exists.");

  const password = input.password ?? randomBytes(24).toString("hex");
  const user = await db.user.create({
    data: {
      orgId,
      name: input.name,
      email: input.email,
      passwordHash: await bcrypt.hash(password, 10),
      role: input.role as (typeof ROLES)[number],
      grade: input.grade ?? null,
      payoutMethod: input.payoutMethod as (typeof PAYOUT_METHODS)[number],
      payoutPhone: input.payoutPhone ?? null,
      passportExpiry: input.passportExpiry ?? null,
      passportCountry: input.passportCountry ?? null,
      departmentId: input.departmentId ?? null,
      managerId: input.managerId ?? null,
    },
  });

  if (!input.password) {
    const org = await db.organization.findUnique({ where: { id: orgId } });
    await sendInviteEmail(
      orgId,
      org?.name ?? "your organization",
      user.email,
      inviter?.name ?? "An administrator",
      user.id
    );
  }
  if (inviter) {
    audit(
      orgId,
      inviter,
      "MEMBER_ADDED",
      user.name + " <" + user.email + "> as " + user.role + (input.password ? "" : " (invited by email)")
    );
  }
  return user;
}

export async function updateMember(
  orgId: string,
  userId: string,
  input: Partial<MemberInput> & { isActive?: boolean }
) {
  const member = await db.user.findFirst({ where: { id: userId, orgId } });
  if (!member) throw new ServiceError("User not found.");

  if (input.role && !ROLES.includes(input.role as (typeof ROLES)[number])) {
    throw new ServiceError("Invalid role.");
  }
  if (
    input.payoutMethod &&
    !PAYOUT_METHODS.includes(input.payoutMethod as (typeof PAYOUT_METHODS)[number])
  ) {
    throw new ServiceError("Invalid payout method.");
  }
  if (input.password && input.password.length < 8) {
    throw new ServiceError("Password must be at least 8 characters.");
  }

  return db.user.update({
    where: { id: userId },
    data: {
      ...(input.name ? { name: input.name } : {}),
      ...(input.role ? { role: input.role as (typeof ROLES)[number] } : {}),
      ...(input.grade !== undefined ? { grade: input.grade || null } : {}),
      ...(input.payoutMethod
        ? { payoutMethod: input.payoutMethod as (typeof PAYOUT_METHODS)[number] }
        : {}),
      ...(input.payoutPhone !== undefined
        ? { payoutPhone: input.payoutPhone || null }
        : {}),
      ...(input.passportExpiry !== undefined
        ? { passportExpiry: input.passportExpiry }
        : {}),
      ...(input.passportCountry !== undefined
        ? { passportCountry: input.passportCountry || null }
        : {}),
      ...(input.departmentId !== undefined
        ? { departmentId: input.departmentId || null }
        : {}),
      ...(input.managerId !== undefined
        ? { managerId: input.managerId || null }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.password
        ? { passwordHash: await bcrypt.hash(input.password, 10) }
        : {}),
    },
  });
}

export async function deactivateMember(
  orgId: string,
  userId: string,
  actingUserId: string
) {
  if (userId === actingUserId) {
    throw new ServiceError("You cannot remove your own account.");
  }
  const member = await db.user.findFirst({ where: { id: userId, orgId } });
  if (!member) throw new ServiceError("User not found.");
  // Soft-delete: trips/expenses/approvals keep their author.
  return db.user.update({ where: { id: userId }, data: { isActive: false } });
}
