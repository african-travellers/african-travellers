import bcrypt from "bcryptjs";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  ApiError,
  handleApi,
  json,
  signAccessToken,
  signRefreshToken,
} from "@/lib/api/auth";
import { serializeUser } from "@/lib/api/serialize";
import { audit } from "@/lib/services/audit";
import { verifyTotp } from "@/lib/services/totp";

export const POST = handleApi(async (request: NextRequest) => {
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  const user = await db.user.findUnique({
    where: { email },
    include: {
      org: { include: { policy: true, perDiemRates: true, _count: { select: { users: true } } } },
    },
  });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new ApiError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
  }
  if (!user.isActive) {
    throw new ApiError(403, "This account has been deactivated.", "DEACTIVATED");
  }

  if (user.mfaSecret) {
    const code = String(body.mfaCode ?? "").trim();
    if (!code) {
      throw new ApiError(401, "Authenticator code required.", "MFA_REQUIRED");
    }
    if (!verifyTotp(user.mfaSecret, code)) {
      throw new ApiError(401, "Invalid authenticator code.", "MFA_INVALID");
    }
  }

  audit(user.orgId, { id: user.id, name: user.name }, "LOGIN", "API sign-in");

  const payload = { userId: user.id, orgId: user.orgId, role: user.role };
  return json({
    user: serializeUser(user, user.org),
    accessToken: await signAccessToken(payload),
    refreshToken: await signRefreshToken(payload),
  });
});
