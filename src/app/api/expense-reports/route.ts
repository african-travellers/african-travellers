import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ApiError, handleApi, json, list, requireApiUser } from "@/lib/api/auth";
import { serializeExpenseReport } from "@/lib/api/serialize";
import { createReportForUser, listReportsForUser as listReports, ServiceError } from "@/lib/services/expense-reports";

export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const mine = searchParams.get("mine") === "1";

  const reports = await listReports(user as never, {
    mineOnly: mine,
    status: status ? status.toUpperCase() : undefined,
  });
  return list(
    reports.map((r) =>
      serializeExpenseReport({
        ...r,
        trip: r.trip as never,
        requester: r.requester as never,
      })
    )
  );
});

export const POST = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  const body = await request.json().catch(() => ({}));
  const tripId = String(body.tripId ?? "");

  if (!tripId) throw new ApiError(400, "tripId is required.");

  try {
    const report = await createReportForUser(user, tripId);
    const full = await db.expenseReport.findUniqueOrThrow({
      where: { id: report.id },
      include: { trip: true, requester: true, expenses: { include: { user: true } } },
    });
    return json(serializeExpenseReport(full), { status: 201 });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});