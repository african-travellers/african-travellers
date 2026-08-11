import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { serializeExpenseReport } from "@/lib/api/serialize";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handleApi(async (_request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(_request);
  const { id } = await params;

  const report = await db.expenseReport.findFirst({
    where: { id, orgId: user.orgId },
    include: {
      trip: true,
      requester: true,
      expenses: {
        include: { user: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!report) throw new ApiError(404, "Expense report not found.", "NOT_FOUND");

  return json(serializeExpenseReport(report));
});