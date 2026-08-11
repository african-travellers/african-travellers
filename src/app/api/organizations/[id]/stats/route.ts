import type { NextRequest } from "next/server";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { dashboardStats } from "@/lib/services/stats";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  if (id !== user.orgId) throw new ApiError(404, "Organization not found.", "NOT_FOUND");
  return json(await dashboardStats(user.orgId));
});
