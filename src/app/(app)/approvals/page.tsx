import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { money, dateRange } from "@/lib/format";
import { countryName } from "@/lib/countries";
import { convert } from "@/lib/fx";
import { PageHeader, Card, EmptyState } from "@/components/ui";

export default async function ApprovalsPage() {
  const user = await requireUser();
  const base = user.org.baseCurrency;
  const canApprove = ["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role);

  const pending = canApprove
    ? await db.trip.findMany({
        where: { orgId: user.orgId, status: "PENDING_APPROVAL" },
        include: { requester: true },
        orderBy: { createdAt: "asc" },
      })
    : [];

  return (
    <>
      <PageHeader
        title="Approvals"
        subtitle={
          canApprove
            ? "Trip requests waiting for a decision"
            : "You do not have approval rights — your own requests appear under Trips"
        }
      />
      {!canApprove ? (
        <EmptyState
          title="Approver access required"
          hint="Ask an admin to grant you the Approver role."
        />
      ) : pending.length === 0 ? (
        <EmptyState title="Queue is clear" hint="No trips waiting for approval." />
      ) : (
        <div className="space-y-4">
          {pending.map((t) => {
            const total = convert(
              t.estFlightCost + t.estHotelCost + t.estGroundCost,
              t.currency,
              base
            );
            const flags = t.policyFlags ? t.policyFlags.split("\n") : [];
            return (
              <Card key={t.id}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <Link
                      href={`/trips/${t.id}`}
                      className="font-medium text-brand-700 hover:underline"
                    >
                      {t.originCity} → {t.destinationCity},{" "}
                      {countryName(t.destinationCountry)}
                    </Link>
                    <p className="mt-0.5 text-sm text-stone-500">
                      {t.requester.name} · {dateRange(t.startDate, t.endDate)} ·{" "}
                      {t.purpose}
                    </p>
                    {flags.length > 0 && (
                      <ul className="mt-2 list-disc pl-5 text-sm text-amber-700">
                        {flags.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold">{money(total, base)}</p>
                    <Link
                      href={`/trips/${t.id}`}
                      className="text-sm font-medium text-brand-600 hover:underline"
                    >
                      Review →
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
