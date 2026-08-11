import type { NextRequest } from "next/server";
import { ApiError, handleApi, json, list, requireApiUser, requireRole } from "@/lib/api/auth";
import {
  createRole,
  deleteRole,
  listRoles,
  updateRole,
  ServiceError,
} from "@/lib/services/roles";

export const GET = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  return list(await listRoles(user.orgId));
});

export const PUT = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const body = await request.json().catch(() => ({}));

  try {
    const input = {
      name: String(body.name ?? "").trim(),
      permissions: Array.isArray(body.permissions)
        ? body.permissions.map(String).filter(Boolean)
        : [],
    };
    if (body.roleId) {
      await updateRole(user, String(body.roleId), input);
    } else {
      await createRole(user, input);
    }
    return json({ ok: true });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});

export const DELETE = handleApi(async (request: NextRequest) => {
  const user = await requireApiUser(request);
  requireRole(user, "ADMIN", "TRAVEL_MANAGER");
  const url = new URL(request.url);
  const roleId = url.pathname.split("/").filter(Boolean).slice(-1)[0];
  try {
    await deleteRole(user, roleId ?? "");
    return json({ ok: true });
  } catch (e) {
    if (e instanceof ServiceError) throw new ApiError(400, e.message);
    throw e;
  }
});