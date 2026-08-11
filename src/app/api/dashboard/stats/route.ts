import type { NextRequest } from "next/server";
import { handleApi, json, requireApiUser } from "@/lib/api/auth";
import { dashboardStats } from "@/lib/services/stats";

export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const includeSubOrgs = request.nextUrl.searchParams.get("includeSubOrgs") === "true";
  return json(await dashboardStats(user.orgId, includeSubOrgs));
});
