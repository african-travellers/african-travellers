import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, list, requireApiUser } from "@/lib/api/auth";
import { serializeTrip } from "@/lib/api/serialize";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  if (id !== user.orgId) throw new ApiError(404, "Organization not found.", "NOT_FOUND");

  const trips = await db.trip.findMany({
    where: { orgId: user.orgId },
    include: { requester: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return list(trips.map(serializeTrip));
});
