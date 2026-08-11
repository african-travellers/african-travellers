// Next.js instrumentation hook: starts the in-process background job loop.
// In serverless production, disable this and hit POST /api/jobs/run from an
// external cron (with the x-jobs-secret header) instead.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DISABLE_JOB_LOOP !== "1") {
    const { runJobs } = await import("@/lib/services/jobs");
    // First run shortly after boot, then every 10 minutes.
    setTimeout(() => runJobs().catch(() => {}), 15_000);
    setInterval(() => runJobs().catch(() => {}), 10 * 60_000);
  }
}
