import type { NextRequest } from "next/server";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { serializeExpenseReport } from "@/lib/api/serialize";
import { decideReportForUser, ServiceError } from "@/lib/services/expense-reports";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const decision = String(body.decision ?? "");
  const comment = String(body.comment ?? "").trim() || null;

  if (decision !== "APPROVED" && decision !== "REJECTED") {
    throw new ApiError(400, "decision must be APPROVED or REJECTED.");
  }

  try {
    const report = await decideReportForUser(user, id, decision, comment);
    return json(serializeExpenseReport(report));
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});