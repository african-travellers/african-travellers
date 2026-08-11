import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, hasPermission } from "@/lib/session";
import { PageHeader, Card } from "@/components/ui";
import { RolesPanel } from "./RolesPanel";

export default async function RolesPage() {
  const user = await requireUser();
  if (!hasPermission(user, "team.manage")) redirect("/dashboard");

  const [roles, members] = await Promise.all([
    db.customRole.findMany({
      where: { orgId: user.orgId },
      include: {
        users: { select: { id: true, name: true, email: true } },
      },
      orderBy: { name: "asc" },
    }),
    db.user.findMany({
      where: { orgId: user.orgId, isActive: true },
      select: { id: true, name: true, email: true, customRoleId: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Custom roles"
        subtitle="Org-defined permission bundles layered over the seeded role set. Members keep their base role and gain the custom grants on top."
      />
      <Card className="mt-4 max-w-4xl">
        <RolesPanel
          roles={roles.map((r) => ({
            id: r.id,
            name: r.name,
            permissions: r.permissions.split(",").filter(Boolean),
            memberCount: r.users.length,
            members: r.users.map((u) => u.name),
          }))}
          members={members.map((m) => ({
            id: m.id,
            name: m.name,
            email: m.email,
            customRoleId: m.customRoleId,
          }))}
        />
      </Card>
    </>
  );
}