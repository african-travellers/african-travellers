import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { handleApi, json, requireApiUser } from "@/lib/api/auth";
import { serializeUser } from "@/lib/api/serialize";

export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const org = await db.organization.findUnique({
    where: { id: user.orgId },
    include: { policy: true, perDiemRates: true, _count: { select: { users: true } } },
  });
  return json(serializeUser(user, org));
});
