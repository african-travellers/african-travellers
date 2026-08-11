import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, list, requireApiUser } from "@/lib/api/auth";
import { tripNights } from "@/lib/policy";
import { bookOffer } from "@/lib/services/booking";
import { ServiceError } from "@/lib/services/trips";

type Ctx = { params: Promise<{ id: string }> };

function serialize(b: {
  id: string;
  kind: string;
  provider: string;
  reference: string;
  summary: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: Date;
}) {
  return { ...b, createdAt: b.createdAt.toISOString() };
}

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const trip = await db.trip.findFirst({ where: { id, orgId: user.orgId } });
  if (!trip) throw new ApiError(404, "Trip not found.", "NOT_FOUND");

  const bookings = await db.booking.findMany({
    where: { tripId: id },
    orderBy: { createdAt: "desc" },
  });
  return list(bookings.map(serialize));
});

// POST { reference } — book one of the offers from GET /offers.
export const POST = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const body = await request.json().catch(() => ({}));

  const trip = await db.trip.findFirst({ where: { id, orgId: user.orgId } });
  if (!trip) throw new ApiError(404, "Trip not found.", "NOT_FOUND");
  const policy = await db.travelPolicy.findUnique({
    where: { orgId: user.orgId },
  });

  try {
    const booking = await bookOffer(
      user,
      id,
      String(body.reference ?? ""),
      tripNights(trip.startDate, trip.endDate),
      policy?.maxHotelPerNight ?? Number.MAX_SAFE_INTEGER
    );
    return json(serialize(booking), { status: 201 });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});
