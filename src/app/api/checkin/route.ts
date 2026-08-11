import type { NextRequest } from "next/server";
import { handleApi, json, requireApiUser } from "@/lib/api/auth";
import { respondCheckin } from "@/lib/services/duty-of-care";

/**
 * POST /api/checkin — mobile "I'm safe" / needs-help. Body:
 * { tripId, response: "OK" | "NEEDS_HELP" }. Idempotent: a trip with no
 * pending check-in returns ok:false rather than erroring (client treats it
 * as "already synced").
 */
export const POST = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const body = await request.json().catch(() => ({}));
  const tripId = String(body.tripId ?? "");
  const response = String(body.response ?? "OK");

  if (response !== "OK" && response !== "NEEDS_HELP") {
    throw new Error("Invalid check-in response.");
  }
  if (!tripId) throw new Error("tripId is required.");

  const checkin = await respondCheckin(
    user,
    tripId,
    response as "OK" | "NEEDS_HELP"
  );
  return json({ ok: Boolean(checkin), response });
});