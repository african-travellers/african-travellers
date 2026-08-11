import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  ApiError,
  handleApi,
  json,
  signAccessToken,
  signRefreshToken,
  verifyToken,
} from "@/lib/api/auth";

export const POST = handleApi(async (request: NextRequest) => {
  const body = await request.json().catch(() => ({}));
  const token = String(body.refreshToken ?? "");
  if (!token) throw new ApiError(400, "refreshToken is required.", "BAD_REQUEST");

  const payload = await verifyToken(token, "refresh");
  const user = await db.user.findUnique({ where: { id: payload.userId } });
  if (!user || !user.isActive) {
    throw new ApiError(401, "Account not found or deactivated.", "UNAUTHENTICATED");
  }

  const fresh = { userId: user.id, orgId: user.orgId, role: user.role };
  return json({
    accessToken: await signAccessToken(fresh),
    refreshToken: await signRefreshToken(fresh),
  });
});
