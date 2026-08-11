import type { NextRequest } from "next/server";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { reconcileTrip } from "@/lib/services/reconciliation";
import { ServiceError } from "@/lib/services/trips";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  try {
    const trip = await reconcileTrip(user, id);
    return json({ id: trip.id, reconciledAt: trip.reconciledAt?.toISOString() });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});
