import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";

const secret = new TextEncoder().encode(
  process.env.SESSION_SECRET ?? "dev-secret-change-in-production"
);

const COOKIE_NAME = "at_session";

export type SessionPayload = {
  userId: string;
  orgId: string;
  role: string;
};

export async function createSession(payload: SessionPayload) {
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  });
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

/**
 * Current user with org, cached per request. Redirects to /logout (which
 * clears the cookie) when the session references a user that no longer
 * exists — e.g. after a database reseed or account removal.
 */
export const requireUser = cache(async () => {
  const session = await getSession();
  if (!session) redirect("/logout");
  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: { org: true, customRole: true },
  });
  if (!user || !user.isActive) redirect("/logout");
  return user;
});

export const SESSION_COOKIE = COOKIE_NAME;

// ---------------------------------------------------------------------------
// Permissions. The four seeded roles map to fixed permission sets; a user with
// a CustomRole gets the union of their role set and the custom grants, so
// existing role checks keep working while custom roles can layer extras on.
// Permission strings are stable API surface — treat additions as additive.
// -------------------------------------------------------------------------//

export type Permission =
  | "trips.read"
  | "trips.create"
  | "trips.approve"
  | "trips.complete"
  | "expense.manage"
  | "expense.report.manage"
  | "user.manage"
  | "policy.edit"
  | "payments.execute"
  | "audit.read"
  | "team.manage"
  | "settings.read";

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  ADMIN: [
    "trips.read",
    "trips.create",
    "trips.approve",
    "trips.complete",
    "expense.manage",
    "expense.report.manage",
    "user.manage",
    "policy.edit",
    "payments.execute",
    "audit.read",
    "team.manage",
    "settings.read",
  ],
  TRAVEL_MANAGER: [
    "trips.read",
    "trips.create",
    "trips.approve",
    "trips.complete",
    "expense.manage",
    "expense.report.manage",
    "user.manage",
    "policy.edit",
    "payments.execute",
    "audit.read",
    "team.manage",
    "settings.read",
  ],
  APPROVER: [
    "trips.read",
    "trips.approve",
    "expense.report.manage",
    "settings.read",
  ],
  TRAVELLER: ["trips.read", "trips.create", "expense.manage", "settings.read"],
};

/** Union of a role's granted permissions plus custom-role CSV grants. */
export function permissionsForUser(user: {
  role: string;
  customRole?: { permissions: string } | null;
}): Permission[] {
  const base = ROLE_PERMISSIONS[user.role] ?? ["settings.read"];
  if (!user.customRole?.permissions) return base;
  const grants = user.customRole.permissions
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean) as Permission[];
  return [...new Set([...base, ...grants])];
}

/** True when the user holds a permission (base role grant or custom grant). */
export function hasPermission(
  user: { role: string; customRole?: { permissions: string } | null },
  permission: Permission
): boolean {
  return permissionsForUser(user).includes(permission);
}

/**
 * Throwaway gate for server actions/services: throws unless the current user
 * holds `permission` (base role or custom role).
 */
export function assertPermission(
  user: { role: string; customRole?: { permissions: string } | null },
  permission: Permission
): void {
  if (!hasPermission(user, permission)) {
    throw new Error(`Permission denied: ${permission}`);
  }
}
