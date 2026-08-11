import type { NextRequest } from "next/server";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { serializeTrip } from "@/lib/api/serialize";
import { decideTripForUser, ServiceError } from "@/lib/services/trips";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const comment = String(body.comment ?? "").trim() || null;

  try {
    const trip = await decideTripForUser(user, id, "APPROVED", comment);
    return json(serializeTrip(trip));
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});
