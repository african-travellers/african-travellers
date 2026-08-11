// One-time tokens for invitations and password resets, delivered via the
// email outbox (drained by the mailer when SMTP is configured).
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { ServiceError } from "./trips";

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

export async function issueToken(
  userId: string,
  purpose: "INVITE" | "RESET",
  ttlHours: number
) {
  const token = randomBytes(32).toString("hex");
  await db.authToken.create({
    data: {
      token,
      userId,
      purpose,
      expiresAt: new Date(Date.now() + ttlHours * 3600_000),
    },
  });
  return token;
}

/** Validates without consuming (for showing the reset form). */
export async function peekToken(token: string) {
  const row = await db.authToken.findUnique({ where: { token } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return null;
  return row;
}

/** Validates and consumes a token; returns its row or throws. */
export async function consumeToken(token: string) {
  const row = await peekToken(token);
  if (!row) throw new ServiceError("This link is invalid or has expired.");
  await db.authToken.update({
    where: { id: row.id },
    data: { usedAt: new Date() },
  });
  return row;
}

export async function queueEmail(
  orgId: string,
  toEmail: string,
  subject: string,
  body: string
) {
  await db.emailOutbox.create({
    data: { orgId, toEmail, subject: `African Travellers — ${subject}`, body },
  });
  import("./mailer").then(({ drainOutbox }) => drainOutbox()).catch(() => {});
}

export async function sendInviteEmail(
  orgId: string,
  orgName: string,
  toEmail: string,
  inviterName: string,
  userId: string
) {
  const token = await issueToken(userId, "INVITE", 72);
  await queueEmail(
    orgId,
    toEmail,
    `You've been invited to ${orgName}`,
    `${inviterName} added you to ${orgName} on African Travellers.\n\n` +
      `Set your password to get started (link valid 72 hours):\n` +
      `${APP_URL}/reset-password/${token}\n\n` +
      `Then sign in at ${APP_URL}/login`
  );
}

export async function sendResetEmail(orgId: string, toEmail: string, userId: string) {
  const token = await issueToken(userId, "RESET", 2);
  await queueEmail(
    orgId,
    toEmail,
    "Password reset",
    `Someone requested a password reset for your African Travellers account.\n\n` +
      `Reset it here (link valid 2 hours):\n${APP_URL}/reset-password/${token}\n\n` +
      `If this wasn't you, you can ignore this email.`
  );
}
