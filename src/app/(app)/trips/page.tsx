import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { dateRange, money } from "@/lib/format";
import { countryName } from "@/lib/countries";
import {
  PageHeader,
  StatusBadge,
  EmptyState,
  btnPrimary,
  btnSecondary,
  Card,
} from "@/components/ui";

export default async function TripsPage() {
  const user = await requireUser();
  const isManager = ["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role);

  const trips = await db.trip.findMany({
    where: isManager ? { orgId: user.orgId } : { requesterId: user.id },
    include: { requester: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <PageHeader
        title="Trips"
        subtitle={
          isManager ? "All trips across the organization" : "Your trip requests"
        }
        action={
          <div className="flex gap-2">
            {isManager && (
              <a href="/exports/trips" className={btnSecondary}>
                Export CSV
              </a>
            )}
            <Link href="/trips/new" className={btnPrimary}>
              + New trip request
            </Link>
          </div>
        }
      />
      {trips.length === 0 ? (
        <EmptyState
          title="No trips yet"
          hint="Create a trip request and the policy engine will route it."
        />
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase">
                <th className="px-5 py-3 font-medium">Route</th>
                <th className="px-5 py-3 font-medium">Traveller</th>
                <th className="px-5 py-3 font-medium">Dates</th>
                <th className="px-5 py-3 font-medium">Est. cost</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {trips.map((t) => {
                const total = t.estFlightCost + t.estHotelCost + t.estGroundCost;
                return (
                  <tr key={t.id} className="hover:bg-stone-50">
                    <td className="px-5 py-3">
                      <Link
                        href={`/trips/${t.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {t.originCity} → {t.destinationCity}
                      </Link>
                      <p className="text-xs text-stone-400">
                        {countryName(t.destinationCountry)}
                      </p>
                    </td>
                    <td className="px-5 py-3">{t.requester.name}</td>
                    <td className="px-5 py-3 text-stone-500">
                      {dateRange(t.startDate, t.endDate)}
                    </td>
                    <td className="px-5 py-3">{money(total, t.currency)}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </Card>
      )}
    </>
  );
}
