import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, list, requireApiUser } from "@/lib/api/auth";
import { requestAdvance } from "@/lib/services/advances";
import { ServiceError } from "@/lib/services/trips";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const trip = await db.trip.findFirst({ where: { id, orgId: user.orgId } });
  if (!trip) throw new ApiError(404, "Trip not found.", "NOT_FOUND");

  const advances = await db.advance.findMany({
    where: { tripId: id },
    orderBy: { createdAt: "desc" },
  });
  return list(
    advances.map((a) => ({
      id: a.id,
      tripId: a.tripId,
      requesterId: a.requesterId,
      amount: a.amount,
      currency: a.currency,
      note: a.note ?? undefined,
      status: a.status,
      createdAt: a.createdAt.toISOString(),
    }))
  );
});

export const POST = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const body = await request.json().catch(() => ({}));

  try {
    const advance = await requestAdvance(
      user,
      id,
      Number(body.amount ?? 0),
      String(body.currency ?? user.org.baseCurrency),
      String(body.note ?? "").trim() || null
    );
    return json({ id: advance.id, status: advance.status }, { status: 201 });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});
