import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, list, requireApiUser } from "@/lib/api/auth";
import { serializeTrip } from "@/lib/api/serialize";
import { createTripForUser, ServiceError } from "@/lib/services/trips";

const STATUSES = ["PENDING_APPROVAL", "APPROVED", "REJECTED", "COMPLETED"];

export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const { searchParams } = request.nextUrl;
  const search = searchParams.get("search")?.trim();
  const status = searchParams.get("status");

  const where: Prisma.TripWhereInput = { orgId: user.orgId };
  if (status && STATUSES.includes(status)) where.status = status as never;
  if (search) {
    where.OR = [
      { purpose: { contains: search } },
      { destinationCity: { contains: search } },
      { originCity: { contains: search } },
      { requester: { name: { contains: search } } },
    ];
  }

  const trips = await db.trip.findMany({
    where,
    include: { requester: true },
    orderBy: { createdAt: "desc" },
  });
  return list(trips.map(serializeTrip));
});

export const POST = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const body = await request.json().catch(() => ({}));

  try {
    const trip = await createTripForUser(user, {
      purpose: String(body.purpose ?? "").trim(),
      originCity: String(body.originCity ?? "").trim(),
      originCountry: String(body.originCountry ?? ""),
      destinationCity: String(body.destinationCity ?? "").trim(),
      destinationCountry: String(body.destinationCountry ?? ""),
      destinationTier: Number(body.destinationTier ?? 2),
      startDate: new Date(String(body.startDate ?? "")),
      endDate: new Date(String(body.endDate ?? "")),
      currency: String(body.currency ?? user.org.baseCurrency),
      estFlightCost: Number(body.estFlightCost ?? 0),
      estHotelCost: Number(body.estHotelCost ?? 0),
      estGroundCost: Number(body.estGroundCost ?? 0),
      emergencyContact: String(body.emergencyContact ?? "").trim() || null,
    });
    return json(serializeTrip(trip), { status: 201 });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});
