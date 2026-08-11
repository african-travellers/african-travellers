import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, requireApiUser, requireRole } from "@/lib/api/auth";
import { importMembersCsv } from "@/lib/services/import";
import { ServiceError } from "@/lib/services/trips";

/**
 * POST /api/users/import — bulk CSV member on-boarding.
 * Body: `{ csv: string }` (raw CSV text). Returns per-row result:
 * { created, invited, errors: [{ row, email, error }] }.
 */
export const POST = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const body = await request.json().catch(() => ({}));
  const csv = String(body.csv ?? "").trim();

  try {
    if (!csv) throw new ServiceError("CSV body is required.");
    const result = await importMembersCsv(user.orgId, user, csv);
    await db.$disconnect();
    return json(result);
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});