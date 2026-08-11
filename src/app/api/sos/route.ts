import type { NextRequest } from "next/server";
import { handleApi, json, requireApiUser } from "@/lib/api/auth";
import { raiseSos } from "@/lib/services/duty-of-care";

/**
 * POST /api/sos — mobile SOS. Body: { tripId?, detail? }. Raises an alert
 * for the active trip (or org-wide) and notifies the requester, attendees,
 * and travel managers.
 */
export const POST = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const body = await request.json().catch(() => ({}));
  const tripId = String(body.tripId ?? "").trim() || null;
  const detail = String(body.detail ?? "").trim() || undefined;

  const alert = await raiseSos(user, tripId, detail);
  return json(
    {
      ok: true,
      sosId: alert.id,
      status: alert.status,
      message: "SOS raised — emergency contact and travel managers notified.",
    },
    { status: 201 }
  );
});