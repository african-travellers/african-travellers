import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { runJobs } from "@/lib/services/jobs";

// External cron entry point. Protect with JOBS_SECRET in production.
export async function POST(request: NextRequest) {
  const secret = process.env.JOBS_SECRET;
  if (secret && request.headers.get("x-jobs-secret") !== secret) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }
  const result = await runJobs();
  return NextResponse.json(result);
}
