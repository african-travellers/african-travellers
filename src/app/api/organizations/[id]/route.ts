import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, requireApiUser, requireRole } from "@/lib/api/auth";
import { serializeOrg } from "@/lib/api/serialize";

type Ctx = { params: Promise<{ id: string }> };

async function loadOwnOrg(orgId: string, requestedId: string) {
  if (requestedId !== orgId) {
    throw new ApiError(404, "Organization not found.", "NOT_FOUND");
  }
  const org = await db.organization.findUnique({
    where: { id: orgId },
    include: { policy: true, perDiemRates: true, _count: { select: { users: true } } },
  });
  if (!org) throw new ApiError(404, "Organization not found.", "NOT_FOUND");
  return org;
}

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  return json(serializeOrg(await loadOwnOrg(user.orgId, id)));
});

export const PATCH = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN");
  const { id } = await params;
  await loadOwnOrg(user.orgId, id);

  const body = await request.json().catch(() => ({}));
  const updated = await db.organization.update({
    where: { id },
    data: {
      ...(body.name ? { name: String(body.name).trim() } : {}),
      ...(body.country ? { country: String(body.country) } : {}),
      ...(body.baseCurrency ? { baseCurrency: String(body.baseCurrency) } : {}),
    },
    include: { policy: true, perDiemRates: true, _count: { select: { users: true } } },
  });
  return json(serializeOrg(updated));
});
