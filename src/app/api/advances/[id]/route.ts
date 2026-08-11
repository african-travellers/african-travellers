import type { NextRequest } from "next/server";
import { ApiError, handleApi, json, requireApiUser } from "@/lib/api/auth";
import { decideAdvance } from "@/lib/services/advances";
import { ServiceError } from "@/lib/services/trips";

type Ctx = { params: Promise<{ id: string }> };

// PATCH { decision: APPROVED | REJECTED | PAID }
export const PATCH = handleApi(async (request: NextRequest, { params }: Ctx) => {
  const user = await requireApiUser(request);
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const decision = String(body.decision ?? "");
  if (!["APPROVED", "REJECTED", "PAID"].includes(decision)) {
    throw new ApiError(400, "decision must be APPROVED, REJECTED or PAID.");
  }

  try {
    const advance = await decideAdvance(user, id, decision as "APPROVED" | "REJECTED" | "PAID");
    return json({ id: advance.id, status: advance.status });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});
