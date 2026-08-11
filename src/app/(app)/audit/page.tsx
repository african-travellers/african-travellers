import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Card, PageHeader, EmptyState } from "@/components/ui";

function when(d: Date) {
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function AuditPage() {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) redirect("/dashboard");

  const logs = await db.auditLog.findMany({
    where: { orgId: user.orgId },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <>
      <PageHeader
        title="Audit log"
        subtitle="Every sensitive action, who did it, and when — append-only."
      />
      {logs.length === 0 ? (
        <EmptyState title="Nothing recorded yet" hint="Approvals, payouts, policy and member changes appear here." />
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-left text-xs tracking-wide text-stone-400 uppercase">
                  <th className="px-5 py-3">When</th>
                  <th className="px-5 py-3">Actor</th>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-5 py-2.5 whitespace-nowrap text-stone-500">
                      {when(l.createdAt)}
                    </td>
                    <td className="px-5 py-2.5 font-medium">{l.actorName}</td>
                    <td className="px-5 py-2.5">
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs text-stone-600">
                        {l.action}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-stone-500">{l.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
