// Custom roles: org-defined permission bundles layered over the seeded roles.
// A member keeps their base Role grants; their CustomRole adds CSV grants on
// top (enforced via session.permissionsForUser).
import { db } from "@/lib/db";
import { audit } from "./audit";

export class ServiceError extends Error {}

export type CustomRoleInput = {
  name: string;
  permissions: string[]; // Permission strings, validated by the caller.
};

export async function listRoles(orgId: string) {
  const roles = await db.customRole.findMany({
    where: { orgId },
    include: { users: { select: { id: true, name: true, email: true } } },
    orderBy: { name: "asc" },
  });
  return roles.map((r) => ({
    id: r.id,
    name: r.name,
    permissions: r.permissions,
    memberCount: r.users.length,
    members: r.users,
  }));
}

export async function createRole(
  actor: { orgId: string; id: string; name: string },
  input: CustomRoleInput
): Promise<{ id: string }> {
  const orgId = actor.orgId;
  if (!input.name.trim()) throw new ServiceError("Role name is required.");
  const name = input.name.trim();
  const existing = await db.customRole.findFirst({
    where: { orgId, name },
  });
  if (existing) throw new ServiceError("A role with this name already exists.");

  const role = await db.customRole.create({
    data: { orgId, name, permissions: input.permissions.join(",") },
  });
  audit(actor.orgId, actor, "ROLE_CREATED", `Custom role "${name}"`);
  return { id: role.id };
}

export async function updateRole(
  actor: { orgId: string; id: string; name: string },
  roleId: string,
  input: CustomRoleInput
): Promise<{ id: string }> {
  const orgId = actor.orgId;
  const role = await db.customRole.findFirst({ where: { id: roleId, orgId } });
  if (!role) throw new ServiceError("Role not found in this org.");

  let name = input.name.trim(); if (!name) name = role.name;
  const dup = await db.customRole.findFirst({
    where: { orgId, name, id: { not: roleId } },
  });
  if (dup) throw new ServiceError("A role with this name already exists.");

  await db.customRole.update({
    where: { id: roleId },
    data: { name, permissions: input.permissions.join(",") },
  });
  audit(actor.orgId, actor, "ROLE_UPDATED", `Custom role "${name}"`);
  return { id: role.id };
}

export async function deleteRole(
  actor: { orgId: string; id: string; name: string },
  roleId: string
) {
  const role = await db.customRole.findFirst({
    where: { id: roleId, orgId: actor.orgId },
  });
  if (!role) throw new ServiceError("Role not found in this org.");
  await db.customRole.delete({ where: { id: roleId } });
  audit(actor.orgId, actor, "ROLE_DELETED", `Custom role "${role.name}"`);
}

/** Assign (or clear) a member's custom role. Membership must be in-org. */
export async function assignRole(
  actor: { orgId: string; id: string; name: string },
  userId: string,
  customRoleId: string | null
) {
  const member = await db.user.findFirst({
    where: { id: userId, orgId: actor.orgId, isActive: true },
  });
  if (!member) throw new ServiceError("Member not found in this org.");

  if (customRoleId) {
    const role = await db.customRole.findFirst({
      where: { id: customRoleId, orgId: actor.orgId },
    });
    if (!role) throw new ServiceError("Role not found in this org.");
  }

await db.user.update({
    where: { id: userId },
    data: { customRoleId },
  });
  audit(
    actor.orgId,
    actor,
    "ROLE_ASSIGNED",
    `Assigned ${member.name} to custom role ${customRoleId ? customRoleId : "none (cleared)"}`
  );
}


