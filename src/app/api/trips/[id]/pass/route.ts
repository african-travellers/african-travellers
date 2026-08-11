import type { NextRequest } from "next/server";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { db } from "@/lib/db";
import { buildTripPass } from "@/lib/services/wallet";

/**
 * GET /api/trips/:id/pass — signed wallet pass for an APPROVED trip with a
 * booking. Returns { pass } JSON the mobile app hands to the "Add to Wallet"
 * flow (Apple Wallet on iOS via a pkpass container on the device, or the web
 * itinerary fallback otherwise).
 */
export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const tripId = request.nextUrl.pathname.split("/").filter(Boolean)[2];

  const trip = await db.trip.findFirst({
    where: { id: tripId, orgId: user.orgId },
    include: {
      requester: { select: { name: true } },
      bookings: {
        where: { status: "BOOKED", kind: "FLIGHT" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });
  if (!trip) throw new ApiError(404, "Trip not found.");
  if (trip.status !== "APPROVED") {
    throw new ApiError(400, "A wallet pass is available once the trip is approved.");
  }

  const booking = trip.bookings[0] ?? null;
  const pass = buildTripPass({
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
    booking: booking
      ? {
          reference: booking.reference,
          summary: booking.summary,
          provider: booking.provider,
          kind: booking.kind,
          status: booking.status,
        }
      : null,
  });

  return json({ pass });
});