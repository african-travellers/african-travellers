import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, list, requireApiUser } from "@/lib/api/auth";
import { serializeApproval } from "@/lib/api/serialize";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;

  const trip = await db.trip.findFirst({ where: { id, orgId: user.orgId } });
  if (!trip) throw new ApiError(404, "Trip not found.", "NOT_FOUND");

  const approvals = await db.tripApproval.findMany({
    where: { tripId: id },
    include: { approver: true },
    orderBy: { createdAt: "desc" },
  });
  return list(approvals.map(serializeApproval));
});
