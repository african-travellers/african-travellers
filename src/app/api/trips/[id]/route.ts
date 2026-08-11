import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { serializeTrip } from "@/lib/api/serialize";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;

  const trip = await db.trip.findFirst({
    where: { id, orgId: user.orgId },
    include: {
      requester: true,
      approvals: { include: { approver: true }, orderBy: { createdAt: "desc" } },
      expenses: { include: { user: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!trip) throw new ApiError(404, "Trip not found.", "NOT_FOUND");
  return json(serializeTrip(trip));
});
