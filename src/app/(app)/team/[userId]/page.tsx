import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { PageHeader, Card } from "@/components/ui";
import { DocumentForm, DeleteDocumentButton, type DocumentView } from "./DocumentForm";

export default async function MemberDocumentsPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const user = await requireUser();
  const canManage = ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);

  const member = await db.user.findFirst({
    where: { id: userId, orgId: user.orgId },
  });
  if (!member) notFound();

  const documents = await db.travelDocument.findMany({
    where: { orgId: user.orgId, userId },
    orderBy: { createdAt: "asc" },
  });

  const self = member.id === user.id;

  return (
    <>
      <PageHeader
        title={`${member.name} — documents`}
        subtitle="Document vault with expiry alerts and corridor compatibility checks"
        action={
          <Link href="/team" className="text-sm font-medium text-brand-600 hover:underline">
            ← Back to team
          </Link>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-stone-700">Document vault</h2>
          {documents.length === 0 ? (
            <p className="text-sm text-stone-400">
              No documents on file. Add a passport first — trips check for 6
              months&apos; validity past the return date.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {documents.map((d) => {
                const expiring = d.expiryDate
                  ? d.expiryDate.getTime() - Date.now() < 180 * 24 * 60 * 60 * 1000
                  : false;
                return (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {d.type.replaceAll("_", " ")}
                        {d.documentCountry ? ` — ${d.documentCountry}` : ""}
                      </p>
                      <p className="text-xs text-stone-500">
                        {d.documentNumber ?? "no number"}
                        {d.expiryDate
                          ? ` · expires ${d.expiryDate.toISOString().slice(0, 10)}`
                          : " · no expiry date"}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      {expiring && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                          expiring
                        </span>
                      )}
                      {d.issuePath && (
                        <a
                          href={d.issuePath}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-brand-600 hover:underline"
                        >
                          View scan
                        </a>
                      )}
                      {canManage && <DeleteDocumentButton id={d.id} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-stone-700">
            {canManage || self ? "Add / edit document" : "Documents"}
          </h2>
          <DocumentForm
            userId={member.id}
            canEdit={canManage || self}
            edit={null}
          />
        </Card>
      </div>
    </>
  );
}