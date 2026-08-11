import { handleApi, json } from "@/lib/api/auth";

// Tokens are stateless; the client discards them. Endpoint exists so the
// desktop client's logout call succeeds.
export const POST = handleApi(async () => json({ ok: true }));
