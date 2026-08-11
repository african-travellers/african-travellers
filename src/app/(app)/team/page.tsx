import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import Link from "next/link";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import { AddMemberForm } from "./AddMemberForm";
import { ImportMembersForm } from "./ImportMembersForm";

export default async function TeamPage() {
  const user = await requireUser();
  const canManage = ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);

  const [members, departments] = await Promise.all([
    db.user.findMany({
      where: { orgId: user.orgId },
      orderBy: { createdAt: "asc" },
    }),
    db.department.findMany({
      where: { orgId: user.orgId },
      orderBy: { name: "asc" },
    }),
  ]);
  const managerOptions = members
    .filter((m) => m.isActive)
    .map((m) => ({ id: m.id, name: m.name }));

  return (
    <>
      <PageHeader title="Team" subtitle={`${members.length} people at ${user.org.name}`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="!p-0 lg:col-span-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase">
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Grade</th>
                <th className="px-5 py-3 font-medium">Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="px-5 py-3">
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-stone-500">{m.email}</p>
                    <Link
                      href={`/team/${m.id}`}
                      className="text-xs font-medium text-brand-600 hover:underline"
                    >
                      Documents
                    </Link>
                  </td>
                  <td className="px-5 py-3">{m.role.replaceAll("_", " ")}</td>
                  <td className="px-5 py-3 text-stone-500">{m.grade ?? "—"}</td>
                  <td className="px-5 py-3 text-stone-500">
                    {m.payoutMethod.replaceAll("_", " ")}
                    {m.payoutPhone && (
                      <span className="block text-xs text-stone-400">
                        {m.payoutPhone}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {canManage && (
          <div className="space-y-4">
            <Card>
              <h2 className="mb-4 text-sm font-semibold text-stone-700">
                Add team member
              </h2>
              <AddMemberForm
                departments={departments.map((d) => ({ id: d.id, name: d.name }))}
                managers={managerOptions}
              />
            </Card>
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <ImportMembersForm />
              </div>
              <a href="/api/users/import/template" download className="text-xs font-medium text-brand-600 hover:underline">
                Download CSV template
              </a>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
