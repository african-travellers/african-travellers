import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, requireApiUser, requireRole } from "@/lib/api/auth";
import { serializeVisa } from "@/lib/api/serialize";

type Ctx = { params: Promise<{ id: string }> };

const RULES = ["VISA_FREE", "VISA_ON_ARRIVAL", "E_VISA", "VISA_REQUIRED"];

export const PATCH = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const { id } = await params;

  const existing = await db.visaRequirement.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Visa requirement not found.", "NOT_FOUND");

  const body = await request.json().catch(() => ({}));
  if (body.rule && !RULES.includes(String(body.rule))) {
    throw new ApiError(400, "Invalid visa rule.");
  }

  const updated = await db.visaRequirement.update({
    where: { id },
    data: {
      ...(body.fromCountry ? { fromCountry: String(body.fromCountry).toUpperCase() } : {}),
      ...(body.toCountry ? { toCountry: String(body.toCountry).toUpperCase() } : {}),
      ...(body.rule ? { rule: body.rule as never } : {}),
      ...(body.maxStayDays !== undefined
        ? { maxStayDays: body.maxStayDays ? Number(body.maxStayDays) : null }
        : {}),
      ...(body.notes !== undefined
        ? { notes: String(body.notes).trim() || null }
        : {}),
    },
  });
  return json(serializeVisa(updated));
});

export const DELETE = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const { id } = await params;

  const existing = await db.visaRequirement.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Visa requirement not found.", "NOT_FOUND");

  await db.visaRequirement.delete({ where: { id } });
  return json({ ok: true });
});
