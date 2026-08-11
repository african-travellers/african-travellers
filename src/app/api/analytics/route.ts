import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  complianceOverview,
  spendByCategory,
  departmentBudgetUtilisation,
} from "@/lib/services/analytics";
import { corridorBenchmarks } from "@/lib/services/benchmarks";

// /api/analytics — session authenticated (web UI). ADMIN/TRAVEL_MANAGER only.
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return new NextResponse("Unauthorized", { status: 401 });
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(session.role)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  void request; // (kept for future ?includeSubOrgs support)
  const [compliance, spend, budgets, benchmarks] = await Promise.all([
    complianceOverview(session.orgId),
    spendByCategory(session.orgId, 6),
    departmentBudgetUtilisation(session.orgId),
    corridorBenchmarks(session.orgId),
  ]);

  return NextResponse.json({ compliance, spend, budgets, benchmarks });
}