import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { countryName } from "@/lib/countries";
import { PageHeader, Card, StatusBadge, EmptyState } from "@/components/ui";
import { CorridorPicker } from "./CorridorPicker";
import { VisaApplicationPanel } from "./VisaApplicationPanel";

export default async function VisaGuidePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const user = await requireUser();
  const { from, to } = await searchParams;

  const requirement =
    from && to && from !== to
      ? await db.visaRequirement.findUnique({
          where: { fromCountry_toCountry: { fromCountry: from, toCountry: to } },
        })
      : null;

  const fromRules = from
    ? await db.visaRequirement.findMany({
        where: { fromCountry: from },
        orderBy: { toCountry: "asc" },
      })
    : [];

  const entry = to ? await db.countryEntry.findUnique({ where: { country: to } }) : null;

  const applications =
    from && to
      ? await db.visaApplication.findMany({
          where: { userId: user.id, fromCountry: from, toCountry: to },
          orderBy: { createdAt: "desc" },
        })
      : [];

  const myPassport = user.passportCountry;
  const applicationViews = applications.map((a) => ({
    id: a.id,
    fromCountry: a.fromCountry,
    toCountry: a.toCountry,
    status: a.status,
    expectedAt: a.expectedAt?.toISOString() ?? null,
    embassy: a.embassy,
  }));

  return (
    <>
      <PageHeader
        title="Visa & entry guide"
        subtitle="Entry requirements for the major African business-travel corridors"
      />
      <Card className="mb-6">
        <CorridorPicker from={from ?? myPassport ?? undefined} to={to} />
        {from && to && from === to && (
          <p className="mt-4 text-sm text-stone-500">
            Domestic travel — no visa required.
          </p>
        )}
        {from && to && from !== to && (
          <div className="mt-5 rounded-lg bg-stone-50 p-4">
            <p className="text-sm text-stone-500">
              {countryName(from)} passport → {countryName(to)}
            </p>
            {requirement ? (
              <div className="mt-2">
                <StatusBadge status={requirement.rule} />
                {requirement.maxStayDays && (
                  <span className="ml-2 text-sm text-stone-600">
                    up to {requirement.maxStayDays} days
                  </span>
                )}
                <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                  {requirement.documents && (
                    <div>
                      <dt className="font-medium text-stone-700">Documents</dt>
                      <dd className="text-stone-600">
                        {requirement.documents.split(",").map((d) => d.trim().replaceAll("_", " ")).join(", ")}
                      </dd>
                    </div>
                  )}
                  {requirement.processingDays && (
                    <div>
                      <dt className="font-medium text-stone-700">Processing</dt>
                      <dd className="text-stone-600">{requirement.processingDays}</dd>
                    </div>
                  )}
                  {requirement.fees && (
                    <div>
                      <dt className="font-medium text-stone-700">Fees</dt>
                      <dd className="text-stone-600">{requirement.fees}</dd>
                    </div>
                  )}
                  {requirement.validityDays && (
                    <div>
                      <dt className="font-medium text-stone-700">Validity</dt>
                      <dd className="text-stone-600">{requirement.validityDays} days once issued</dd>
                    </div>
                  )}
                  {requirement.entryRestrictions && (
                    <div>
                      <dt className="font-medium text-stone-700">Entry notes</dt>
                      <dd className="text-stone-600">{requirement.entryRestrictions}</dd>
                    </div>
                  )}
                  {requirement.healthNote && (
                    <div>
                      <dt className="font-medium text-stone-700">Health</dt>
                      <dd className="text-stone-600">{requirement.healthNote}</dd>
                    </div>
                  )}
                </dl>
                {requirement.notes && (
                  <p className="mt-2 text-sm text-stone-600">{requirement.notes}</p>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-stone-500">
                No data for this corridor yet — verify with the embassy.
              </p>
            )}
          </div>
        )}

        {entry && (
          <div className="mt-4 rounded-lg border border-stone-200 bg-white p-4 text-sm">
            <p className="font-medium text-stone-700">
              {countryName(to!)} — entry &amp; border info
            </p>
<ul className="mt-2 space-y-1.5 text-stone-600">
              {entry.healthNote && <li>Health: {entry.healthNote}</li>}
              {entry.currencyDeclarations && <li>Currency: {entry.currencyDeclarations}</li>}
              {entry.borderNotes && <li>Border: {entry.borderNotes}</li>}
              {entry.riskNote && <li>Risk: {entry.riskNote}</li>}
            </ul>
            {entry.lastCheckedAt && (
              <p className="mt-2 text-xs text-stone-400">
                Last checked {entry.lastCheckedAt.toDateString()}
                {entry.source ? ` · ${entry.source}` : ""}
              </p>
            )}
          </div>
        )}

        {from && to && from !== to && (
          <div className="mt-4 border-t border-stone-200 pt-4">
            <VisaApplicationPanel from={from} to={to} applications={applicationViews} userId={user.id} />
          </div>
        )}
      </Card>

      {from && fromRules.length > 0 && (
        <Card className="!p-0">
          <div className="border-b border-stone-200 px-5 py-3">
            <h2 className="text-sm font-semibold text-stone-700">
              All destinations for a {countryName(from)} passport
            </h2>
          </div>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-stone-100">
              {fromRules.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 font-medium">{countryName(r.toCountry)}</td>
                  <td className="px-5 py-3">
                    <StatusBadge status={r.rule} />
                  </td>
                  <td className="px-5 py-3 text-stone-500">
                    {r.maxStayDays ? `${r.maxStayDays} days` : ""}
                  </td>
                  <td className="px-5 py-3 text-xs text-stone-400">
                    {r.documents
                      ? r.documents.split(",").slice(0, 3).map((d) => d.trim().replaceAll("_", " ")).join(", ") + (r.documents.split(",").length > 3 ? " …" : "")
                      : r.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {!from && (
        <EmptyState
          title="Pick a passport country"
          hint="Select a corridor above to see entry requirements."
        />
      )}
    </>
  );
}