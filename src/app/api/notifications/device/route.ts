import type { NextRequest } from "next/server";
import { handleApi, json, requireApiUser } from "@/lib/api/auth";
import { registerDevice, unregisterDevice } from "@/lib/services/push";

/** POST /api/notifications/device — register the Expo push token on login. */
export const POST = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const body = await request.json().catch(() => ({}));
  const token = String(body.token ?? "").trim();
  const platform = String(body.platform ?? "").trim() || null;

  if (!token) throw new Error("Device token is required.");
  return json(
    await registerDevice({
      orgId: user.orgId,
      userId: user.id,
      token,
      platform,
    })
  );
});

/** DELETE /api/notifications/device?token=... — remove on sign-out. */
export const DELETE = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (token) await unregisterDevice(user.id, token);
  return json({ ok: true });
});