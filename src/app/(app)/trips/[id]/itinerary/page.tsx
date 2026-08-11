import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { buildTripPass } from "@/lib/services/wallet";
import { dateShort } from "@/lib/format";
import { countryName } from "@/lib/countries";
import { Card, PageHeader, StatusBadge } from "@/components/ui";

export default async function TripItineraryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;

  const isManager = ["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role);
  const trip = await db.trip.findFirst({
    where: isManager
      ? { id, orgId: user.orgId }
      : { id, orgId: user.orgId, requesterId: user.id },
    include: {
      requester: { select: { name: true } },
      bookings: {
        where: { status: "BOOKED" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });
  if (!trip) notFound();

  const boarding =
    trip.status === "APPROVED" && trip.bookings[0]?.kind === "FLIGHT"
      ? buildTripPass({
          tripId: trip.id,
          orgId: trip.orgId,
          requesterName: trip.requester.name,
          originCity: trip.originCity,
          originCountry: trip.originCountry,
          destinationCity: trip.destinationCity,
          destinationCountry: trip.destinationCountry,
          startDate: trip.startDate,
          endDate: trip.endDate,
          insuranceRef: trip.insuranceReference,
          emergencyContact: trip.emergencyContact,
          booking: trip.bookings[0]
            ? {
                reference: trip.bookings[0].reference,
                summary: trip.bookings[0].summary,
                provider: trip.bookings[0].provider,
                kind: trip.bookings[0].kind,
                status: trip.bookings[0].status,
              }
            : null,
        })
      : null;

  if (!boarding) {
    redirect(`/trips/${trip.id}`);
  }

  return (
    <>
      <PageHeader
        title="Boarding pass"
        subtitle={`Print-friendly itinerary for ${trip.requester.name}`}
      />
      <Card className="mx-auto max-w-md !p-0">
        <div className="rounded-t-xl bg-gradient-to-r from-brand-600 to-brand-500 p-5 text-white">
          <p className="text-xs font-semibold tracking-widest uppercase opacity-80">
            African Travellers · Boarding pass
          </p>
          <p className="mt-3 text-xl font-bold">
            {trip.originCity} → {trip.destinationCity}
          </p>
          <p className="text-xs opacity-90">
            {countryName(trip.originCountry)} → {countryName(trip.destinationCountry)}
          </p>
        </div>
        <div className="space-y-4 p-5">
          <div className="flex justify-between text-sm">
            <span className="text-stone-500">Traveller</span>
            <span className="font-medium text-stone-800">{boarding.requesterName}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-stone-500">Dates</span>
            <span className="font-medium text-stone-800">
              {dateShort(trip.startDate)} – {dateShort(trip.endDate)}
            </span>
          </div>
          {boarding.boarding && (
            <div className="rounded-lg border border-stone-200 p-3">
              <p className="text-xs text-stone-500">Flight booking</p>
              <p className="mt-1 text-sm font-semibold text-stone-800">
                {boarding.boarding.summary}
              </p>
              <p className="text-xs text-stone-500">Ref: {boarding.boarding.reference}</p>
            </div>
          )}
          {/* Boarding-pass style decorative barcode */}
          <div className="flex justify-center rounded-lg bg-stone-100 py-6">
            <div className="font-mono text-2xl tracking-[0.35em] text-stone-700">
              |||||||||||||||| <span className="text-xs tracking-widest">AT-{trip.id.slice(0, 6).toUpperCase()}</span>
            </div>
          </div>
          <div className="space-y-1 text-xs">
            {trip.insuranceReference && (
              <p className="text-stone-500">
                Insurance ref: <span className="text-stone-700">{trip.insuranceReference}</span>
              </p>
            )}
            {trip.emergencyContact && (
              <p className="text-stone-500">
                Emergency contact: <span className="text-stone-700">{trip.emergencyContact}</span>
              </p>
            )}
            <p className="text-stone-400">
              Pass ID {boarding.passId} · signed {new Date(boarding.issuedAt).toLocaleString()}
            </p>
          </div>
        </div>
      </Card>
    </>
  );
}