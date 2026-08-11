import type { NextRequest } from "next/server";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { serializeExpenseReport } from "@/lib/api/serialize";
import { reimburseReportForUser, ServiceError } from "@/lib/services/expense-reports";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;

  try {
    const report = await reimburseReportForUser(user, id);
    return json(serializeExpenseReport(report));
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});