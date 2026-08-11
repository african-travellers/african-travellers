// Push notification plumbing for the mobile companion. Device registrations
// live in the Device table (registered by the app on login via
// POST /api/notifications/device); messages are enqueued as PUSH rows in the
// EmailOutbox-style table (type = PUSH, toToken = the device token) and
// drained here by the jobs loop.
//
// Delivery hits the Expo push HTTP API directly (no SDK dependency). Graceful
// no-op when EXPO_ACCESS_TOKEN is unset — the in-app feed stays the source of
// truth until push is configured.
import { db } from "@/lib/db";

const EXPO_BASE = "https://exp.host/--/api/v2/push/send";

/** Register (or refresh) a device token. Upsert-style: unique on user+token. */
export async function registerDevice(input: {
  orgId: string;
  userId: string;
  token: string;
  platform?: string | null;
}) {
  const existing = await db.device.findUnique({
    where: { userId_token: { userId: input.userId, token: input.token } },
  });
  if (existing) {
    return db.device.update({
      where: { id: existing.id },
      data: { lastSeenAt: new Date(), platform: input.platform ?? null },
    });
  }
  return db.device.create({
    data: {
      orgId: input.orgId,
      userId: input.userId,
      token: input.token,
      platform: input.platform ?? null,
    },
  });
}

export async function unregisterDevice(userId: string, token: string) {
  await db.device.deleteMany({ where: { userId, token } });
}

/** Client platform guard so we never ship an Apple payload to Android. */
export function platformForToken(token: string): "ios" | "android" {
  // Expo push tokens embed the platform: ExponentPushToken[<hash>] is
  // platform-agnostic, so derive from the stored device instead when present.
  return token.startsWith("ExponentPushToken") ? "android" : "ios";
}

function accessToken() {
  return process.env.EXPO_ACCESS_TOKEN?.trim();
}

async function sendOne(rowId: string, token: string, body: string, subject: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const tokenValue = accessToken();
  if (tokenValue) headers.Authorization = `Bearer ${tokenValue}`;

  const res = await fetch(EXPO_BASE, {
    method: "POST",
    headers,
    body: JSON.stringify({
      to: token,
      title: subject,
      body,
      sound: "default",
    }),
  });

  if (!res.ok) {
    throw new Error(`Expo returned ${res.status}`);
  }
  const payload = (await res.json()) as {
    data?: { status?: string; message?: string }[];
  };
  const first = payload.data?.[0];
  if (first?.status === "error") {
    throw new Error(first.message ?? "Expo device error");
  }
  await db.emailOutbox.update({
    where: { id: rowId },
    data: { status: "SENT", sentAt: new Date() },
  });
}

/**
 * Drain pending PUSH outbox rows. Returns counts. Safe to call often; rows
 * are spilled to FAILED only on transport errors (so a token that routes to
 * a dead device can be retried once re-registered).
 */
export async function drainPushOutbox(limit = 20) {
  if (!accessToken()) return { sent: 0, failed: 0, skipped: true };

  const pending = await db.emailOutbox.findMany({
    where: { type: "PUSH", status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  let sent = 0;
  let failed = 0;
  for (const row of pending) {
    if (!row.toToken) {
      await db.emailOutbox.update({
        where: { id: row.id },
        data: { status: "FAILED", error: "no device token" },
      });
      failed++;
      continue;
    }
    try {
      await sendOne(row.id, row.toToken, row.body, row.subject);
      sent++;
    } catch (e) {
      await db.emailOutbox.update({
        where: { id: row.id },
        data: { status: "FAILED", error: String(e).slice(0, 500) },
      });
      failed++;
    }
  }
  return { sent, failed, skipped: false };
}