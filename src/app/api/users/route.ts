import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, list, requireApiUser, requireRole } from "@/lib/api/auth";
import { serializeUser } from "@/lib/api/serialize";
import { assertCanManageTeam, createMember } from "@/lib/services/team";
import { ServiceError } from "@/lib/services/trips";

export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const { searchParams } = request.nextUrl;
  const search = searchParams.get("search")?.trim();
  const role = searchParams.get("role");

  const where: Prisma.UserWhereInput = { orgId: user.orgId, isActive: true };
  if (role) where.role = role as never;
  if (search) {
    where.OR = [{ name: { contains: search } }, { email: { contains: search } }];
  }

  const users = await db.user.findMany({ where, orderBy: { name: "asc" } });
  return list(users.map((u) => serializeUser(u)));
});

export const POST = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const body = await request.json().catch(() => ({}));

  try {
    assertCanManageTeam(user);
    const created = await createMember(user.orgId, {
      name: String(body.name ?? "").trim(),
      email: String(body.email ?? "").trim().toLowerCase(),
      role: String(body.role ?? "TRAVELLER"),
      grade: String(body.grade ?? "").trim() || null,
      payoutMethod: String(body.payoutMethod ?? "BANK_TRANSFER"),
      payoutPhone: String(body.payoutPhone ?? "").trim() || null,
      passportExpiry: body.passportExpiry ? new Date(body.passportExpiry) : null,
      password: String(body.password ?? "") || undefined,
      passportCountry: String(body.passportCountry ?? "") || null,
      departmentId: String(body.departmentId ?? "") || null,
      managerId: String(body.managerId ?? "") || null,
    },
    { id: user.id, name: user.name });
    return json(serializeUser(created), { status: 201 });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});
