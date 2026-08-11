import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const secret = new TextEncoder().encode(
  process.env.SESSION_SECRET ?? "dev-secret-change-in-production"
);

const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password"];

// Desktop client origins (Vite dev server + Tauri webview).
const ALLOWED_ORIGINS = new Set([
  "http://localhost:1420",
  "http://127.0.0.1:1420",
  "http://localhost:8081", // Expo web (mobile app dev)
  "http://127.0.0.1:8081",
  "tauri://localhost",
  "http://tauri.localhost",
  "https://tauri.localhost",
]);

function withCors(response: NextResponse, origin: string | null) {
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Vary", "Origin");
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    );
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization"
    );
    response.headers.set("Access-Control-Max-Age", "86400");
  }
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const origin = request.headers.get("origin");

  // API routes: bearer-token auth is handled in the route handlers;
  // the middleware only adds CORS and answers preflights.
  if (pathname.startsWith("/api")) {
    if (request.method === "OPTIONS") {
      return withCors(new NextResponse(null, { status: 204 }), origin);
    }
    return withCors(NextResponse.next(), origin);
  }

  // /logout always passes through — it clears the cookie itself.
  if (pathname === "/logout") return NextResponse.next();

  const isPublic =
    pathname === "/" ||
    pathname.startsWith("/uploads") ||
    PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  const token = request.cookies.get("at_session")?.value;
  let authenticated = false;
  if (token) {
    try {
      await jwtVerify(token, secret);
      authenticated = true;
    } catch {
      authenticated = false;
    }
  }

  if (!authenticated && !isPublic) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  // Signed-in users skip the auth pages (but can still view the landing page).
  if (authenticated && PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|uploads/|.*\\.png$|.*\\.svg$|.*\\.jpg$|.*\\.jpeg$|.*\\.webp$|.*\\.pdf$).*)",
  ],
};
