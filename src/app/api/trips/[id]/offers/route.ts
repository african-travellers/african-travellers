import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { tripNights } from "@/lib/policy";
import { searchFlightsLive, searchHotels } from "@/lib/services/booking";

type Ctx = { params: Promise<{ id: string }> };

// Normalized flight + hotel offers for an approved trip (MOCK provider today).
export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const trip = await db.trip.findFirst({ where: { id, orgId: user.orgId } });
  if (!trip) throw new ApiError(404, "Trip not found.", "NOT_FOUND");
  if (trip.status !== "APPROVED") {
    throw new ApiError(400, "Offers are only available for approved trips.");
  }

  const policy = await db.travelPolicy.findUnique({
    where: { orgId: user.orgId },
  });
  const nights = tripNights(trip.startDate, trip.endDate);
  return json({
    flights: await searchFlightsLive(trip),
    hotels: searchHotels(
      trip,
      nights,
      policy?.maxHotelPerNight ?? Number.MAX_SAFE_INTEGER
    ),
  });
});
