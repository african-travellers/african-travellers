import { SignJWT, jwtVerify } from "jose";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

const secret = new TextEncoder().encode(
  process.env.SESSION_SECRET ?? "dev-secret-change-in-production"
);

export type TokenPayload = {
  userId: string;
  orgId: string;
  role: string;
  tokenType: "access" | "refresh";
};

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = "ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function signAccessToken(p: Omit<TokenPayload, "tokenType">) {
  return new SignJWT({ ...p, tokenType: "access" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(secret);
}

export async function signRefreshToken(p: Omit<TokenPayload, "tokenType">) {
  return new SignJWT({ ...p, tokenType: "refresh" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);
}

export async function verifyToken(
  token: string,
  expected: "access" | "refresh"
): Promise<TokenPayload> {
  try {
    const { payload } = await jwtVerify(token, secret);
    const p = payload as unknown as TokenPayload;
    if (p.tokenType !== expected) {
      throw new ApiError(401, "Wrong token type.", "INVALID_TOKEN");
    }
    return p;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(401, "Invalid or expired token.", "INVALID_TOKEN");
  }
}

/** Verify the Bearer access token and load the user with their org. */
export async function requireApiUser(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new ApiError(401, "Missing bearer token.", "UNAUTHENTICATED");

  const payload = await verifyToken(token, "access");
  const user = await db.user.findUnique({
    where: { id: payload.userId },
    include: { org: true },
  });
  if (!user || !user.isActive) {
    throw new ApiError(401, "Account not found or deactivated.", "UNAUTHENTICATED");
  }
  return user;
}

export function requireRole(user: { role: string }, ...roles: string[]) {
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "You do not have permission to do this.", "FORBIDDEN");
  }
}

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

/** List envelope the desktop client expects: { data, meta }. */
export function list<T>(items: T[]) {
  return NextResponse.json({
    data: items,
    meta: { total: items.length, page: 1, limit: items.length, totalPages: 1 },
  });
}

/** Wrap a route handler so ApiError (and unknown errors) become JSON responses. */
export function handleApi<Args extends unknown[]>(
  handler: (...args: Args) => Promise<NextResponse>
) {
  return async (...args: Args): Promise<NextResponse> => {
    try {
      return await handler(...args);
    } catch (e) {
      if (e instanceof ApiError) {
        return NextResponse.json(
          { message: e.message, code: e.code },
          { status: e.status }
        );
      }
      console.error("API error:", e);
      return NextResponse.json(
        { message: "Internal server error.", code: "INTERNAL" },
        { status: 500 }
      );
    }
  };
}
