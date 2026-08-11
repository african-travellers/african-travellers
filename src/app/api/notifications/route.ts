import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { handleApi, json, requireApiUser } from "@/lib/api/auth";

export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const unreadOnly = request.nextUrl.searchParams.get("unread") === "true";

  const notifications = await db.notification.findMany({
    where: { userId: user.id, ...(unreadOnly ? { read: false } : {}) },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return json(
    notifications.map((n) => ({
      id: n.id,
      type: n.type,
      message: n.message,
      tripId: n.tripId ?? undefined,
      read: n.read,
      createdAt: n.createdAt.toISOString(),
    }))
  );
});

// Mark all of the caller's notifications as read.
export const PATCH = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  await db.notification.updateMany({
    where: { userId: user.id, read: false },
    data: { read: true },
  });
  return json({ ok: true });
});
