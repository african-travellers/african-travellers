import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { handleApi, list, requireApiUser } from "@/lib/api/auth";
import { serializeOrg } from "@/lib/api/serialize";

// Multi-tenancy: a user only ever sees their own organization, so the
// "list" is always exactly one entry.
export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const org = await db.organization.findUnique({
    where: { id: user.orgId },
    include: { policy: true, perDiemRates: true, _count: { select: { users: true } } },
  });
  return list(org ? [serializeOrg(org)] : []);
});
