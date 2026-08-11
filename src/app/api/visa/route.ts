import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, list, requireApiUser, requireRole } from "@/lib/api/auth";
import { serializeVisa } from "@/lib/api/serialize";

const RULES = ["VISA_FREE", "VISA_ON_ARRIVAL", "E_VISA", "VISA_REQUIRED"];

export const GET = handleApi(async (request: NextRequest) => {
  await requireApiUser(request);
  const { searchParams } = request.nextUrl;
  const fromCountry = searchParams.get("fromCountry");
  const toCountry = searchParams.get("toCountry");
  const rule = searchParams.get("rule");

  const where: Prisma.VisaRequirementWhereInput = {};
  if (fromCountry) where.fromCountry = fromCountry;
  if (toCountry) where.toCountry = toCountry;
  if (rule && RULES.includes(rule)) where.rule = rule as never;

  const corridors = await db.visaRequirement.findMany({
    where,
    orderBy: [{ fromCountry: "asc" }, { toCountry: "asc" }],
  });
  return list(corridors.map(serializeVisa));
});

export const POST = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const body = await request.json().catch(() => ({}));

  const fromCountry = String(body.fromCountry ?? "").toUpperCase();
  const toCountry = String(body.toCountry ?? "").toUpperCase();
  const rule = String(body.rule ?? "");
  if (!fromCountry || !toCountry || !RULES.includes(rule)) {
    throw new ApiError(400, "fromCountry, toCountry and a valid rule are required.");
  }

  const corridor = await db.visaRequirement.upsert({
    where: { fromCountry_toCountry: { fromCountry, toCountry } },
    update: {
      rule: rule as never,
      maxStayDays: body.maxStayDays ? Number(body.maxStayDays) : null,
      notes: String(body.notes ?? "").trim() || null,
    },
    create: {
      fromCountry,
      toCountry,
      rule: rule as never,
      maxStayDays: body.maxStayDays ? Number(body.maxStayDays) : null,
      notes: String(body.notes ?? "").trim() || null,
    },
  });
  return json(serializeVisa(corridor), { status: 201 });
});
