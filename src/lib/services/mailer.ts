// Email delivery worker for the EmailOutbox.
//
// Configure via env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM.
// Without SMTP_HOST, delivery is skipped and rows stay PENDING — the in-app
// notification feed remains the source of truth. Swap nodemailer for a
// provider SDK (Resend/SES/WhatsApp) behind this same drainOutbox() seam.
import nodemailer from "nodemailer";
import { db } from "@/lib/db";

function transport() {
  if (!process.env.SMTP_HOST) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
}

let draining = false;

/** Best-effort delivery of pending outbox rows. Safe to call fire-and-forget. */
export async function drainOutbox(limit = 20) {
  const t = transport();
  if (!t || draining) return { sent: 0, failed: 0, skipped: !t };
  draining = true;
  let sent = 0;
  let failed = 0;
  try {
    const pending = await db.emailOutbox.findMany({
      where: { type: "EMAIL", status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
    for (const row of pending) {
      try {
        await t.sendMail({
          from: process.env.SMTP_FROM ?? "African Travellers <no-reply@africantravellers.com>",
          to: row.toEmail,
          subject: row.subject,
          text: row.body,
        });
        await db.emailOutbox.update({
          where: { id: row.id },
          data: { status: "SENT", sentAt: new Date() },
        });
        sent++;
      } catch (e) {
        await db.emailOutbox.update({
          where: { id: row.id },
          data: { status: "FAILED", error: String(e).slice(0, 500) },
        });
        failed++;
      }
    }
  } finally {
    draining = false;
  }
  return { sent, failed, skipped: false };
}
