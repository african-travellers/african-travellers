import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, requireApiUser, requireRole } from "@/lib/api/auth";
import { serializeUser } from "@/lib/api/serialize";
import { deactivateMember, updateMember } from "@/lib/services/team";
import { ServiceError } from "@/lib/services/trips";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const target = await db.user.findFirst({ where: { id, orgId: user.orgId } });
  if (!target) throw new ApiError(404, "User not found.", "NOT_FOUND");
  return json(serializeUser(target));
});

export const PATCH = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const { id } = await params;
  const body = await request.json().catch(() => ({}));

  try {
    const updated = await updateMember(user.orgId, id, {
      name: body.name !== undefined ? String(body.name).trim() : undefined,
      role: body.role !== undefined ? String(body.role) : undefined,
      grade: body.grade !== undefined ? String(body.grade).trim() : undefined,
      payoutMethod:
        body.payoutMethod !== undefined ? String(body.payoutMethod) : undefined,
      payoutPhone:
        body.payoutPhone !== undefined ? String(body.payoutPhone).trim() : undefined,
      passportExpiry:
        body.passportExpiry !== undefined
          ? body.passportExpiry
            ? new Date(body.passportExpiry)
            : null
          : undefined,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : undefined,
      password: body.password ? String(body.password) : undefined,
    });
    return json(serializeUser(updated));
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});

export const DELETE = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const { id } = await params;

  try {
    await deactivateMember(user.orgId, id, user.id);
    return json({ ok: true });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});
