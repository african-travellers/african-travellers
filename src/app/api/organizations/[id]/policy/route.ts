import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, requireApiUser, requireRole } from "@/lib/api/auth";
import { serializeOrgSettings } from "@/lib/api/serialize";

type Ctx = { params: Promise<{ id: string }> };

function assertOwnOrg(orgId: string, requestedId: string) {
  if (requestedId !== orgId) {
    throw new ApiError(404, "Organization not found.", "NOT_FOUND");
  }
}

async function loadSettings(orgId: string) {
  const [policy, perDiemRates] = await Promise.all([
    db.travelPolicy.findUnique({ where: { orgId } }),
    db.perDiemRate.findMany({ where: { orgId } }),
  ]);
  return serializeOrgSettings(policy, perDiemRates);
}

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  assertOwnOrg(user.orgId, id);
  return json(await loadSettings(user.orgId));
});

export const PATCH = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const { id } = await params;
  assertOwnOrg(user.orgId, id);

  const body = await request.json().catch(() => ({}));

  // The desktop policy form posts flat keys ("perDiemRates.tier1"); also
  // accept a nested perDiemRates object.
  const num = (v: unknown) => {
    const n = Number(v);
    return isNaN(n) || n < 0 ? undefined : Math.round(n);
  };
  const tier = (n: number) =>
    num(body[`perDiemRates.tier${n}`] ?? body.perDiemRates?.[`tier${n}`] ?? body[`tier${n}`]);

  const policyData = {
    ...(num(body.autoApproveThreshold) !== undefined
      ? { autoApproveThreshold: num(body.autoApproveThreshold)! }
      : {}),
    ...(num(body.maxFlightCost) !== undefined
      ? { maxFlightCost: num(body.maxFlightCost)! }
      : {}),
    ...(num(body.maxHotelPerNight) !== undefined
      ? { maxHotelPerNight: num(body.maxHotelPerNight)! }
      : {}),
    ...(num(body.minAdvanceDays) !== undefined
      ? { minAdvanceDays: num(body.minAdvanceDays)! }
      : {}),
    ...([1, 2].includes(Number(body.approvalLevels))
      ? { approvalLevels: Number(body.approvalLevels) }
      : {}),
  };

  const ops = [];
  if (Object.keys(policyData).length > 0) {
    ops.push(
      db.travelPolicy.upsert({
        where: { orgId: user.orgId },
        update: policyData,
        create: { orgId: user.orgId, ...policyData },
      })
    );
  }
  for (const t of [1, 2, 3]) {
    const rate = tier(t);
    if (rate !== undefined) {
      ops.push(
        db.perDiemRate.upsert({
          where: { orgId_tier: { orgId: user.orgId, tier: t } },
          update: { dailyRate: rate },
          create: { orgId: user.orgId, tier: t, dailyRate: rate },
        })
      );
    }
  }
  if (ops.length > 0) await db.$transaction(ops);

  return json(await loadSettings(user.orgId));
});
