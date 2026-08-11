import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { PageHeader, Card } from "@/components/ui";
import { dateShort } from "@/lib/format";
import { resolveSosAction } from "@/lib/actions/checkins";

export default async function DutyOfCarePage() {
  const user = await requireUser();
  const isManager = ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);

  const activeTrips = await db.trip.findMany({
    where: {
      orgId: user.orgId,
      status: { in: ["APPROVED", "COMPLETED"] },
      endDate: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
    },
    include: {
      requester: true,
      attendees: { select: { userId: true } },
      checkIns: { orderBy: { dueAt: "asc" } },
    },
    orderBy: { startDate: "asc" },
    take: 20,
  });

  const openSos = await db.sosAlert.findMany({
    where: { orgId: user.orgId, status: "OPEN" },
    include: { trip: { include: { requester: true } } },
    orderBy: { createdAt: "desc" },
  });

  const myOpenSos =
    user.role === "TRAVELLER"
      ? await db.sosAlert.findMany({
          where: { orgId: user.orgId, userId: user.id, status: "OPEN" },
          include: { trip: true },
          orderBy: { createdAt: "desc" },
        })
      : [];

  const now = Date.now();

  return (
    <>
      <PageHeader
        title="Duty of care"
        subtitle="Check-ins, advisories and emergency status for trips."
      />

      {openSos.length > 0 && isManager && (
        <Card className="mb-4 border-red-200 bg-red-50">
          <h2 className="text-sm font-semibold text-red-800">
            Open SOS alerts ({openSos.length})
          </h2>
          <ul className="mt-2 space-y-2">
            {openSos.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium text-red-900">
                    {s.trip?.requester.name ?? `User ${s.userId}`}
                    {s.trip ? ` — trip to ${s.trip.destinationCity}` : ""}
                  </p>
                  <p className="text-xs text-red-700">
                    {s.detail} · raised {new Date(s.createdAt).toLocaleString()}
                  </p>
                </div>
                <form action={resolveSosAction}>
                  <input type="hidden" name="sosId" value={s.id} />
                  <button
                    type="submit"
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Mark resolved
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {myOpenSos.map((s) => (
        <Card key={s.id} className="mb-4 border-red-200 bg-red-50">
          <p className="text-sm font-semibold text-red-800">
            Your SOS is open{s.trip ? ` (trip to ${s.trip.destinationCity})` : ""}
          </p>
          <p className="mt-1 text-sm text-red-700">
            {s.detail} — help has been notified. Stay put and keep your phone
            reachable.
          </p>
        </Card>
      ))}

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-stone-700">
          Active trips &amp; check-ins
        </h2>
        {activeTrips.length === 0 ? (
          <p className="text-sm text-stone-400">
            No active trips. Approved trips generate a check-in schedule
            automatically.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {activeTrips.map((t) => {
              const mine =
                t.requesterId === user.id ||
                t.attendees.some((a) => a.userId === user.id);
              const nextDue = t.checkIns.find(
                (c) => !c.respondedAt && c.dueAt.getTime() <= now
              );
              const overdueCount = t.checkIns.filter(
                (c) =>
                  !c.respondedAt &&
                  c.dueAt.getTime() + 8 * 60 * 60 * 1000 < now
              ).length;
              const upcoming = t.checkIns.find(
                (c) => !c.respondedAt && c.dueAt.getTime() > now
              );
              const safe = t.checkIns.filter((c) => c.response === "OK").length;
              return (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/trips/${t.id}`}
                      className="font-medium text-brand-700 hover:underline"
                    >
                      {t.originCity} → {t.destinationCity}
                    </Link>
                    <p className="text-xs text-stone-400">
                      {t.requester.name} · {dateShort(t.startDate)} →{" "}
                      {dateShort(t.endDate)}
                      {mine ? " · yours" : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    {nextDue ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        check-in due now
                      </span>
                    ) : upcoming ? (
                      <span className="text-xs text-stone-400">
                        next due {dateShort(upcoming.dueAt)} ({safe} confirmed safe)
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                        all check-ins done
                      </span>
                    )}
                    {overdueCount > 0 && (
                      <p className="mt-1 text-xs font-medium text-red-600">
                        {overdueCount} missed
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}