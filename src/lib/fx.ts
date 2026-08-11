// FX conversion.
//
// convert() stays synchronous: it reads an in-memory rate table that starts
// from the static fallback below and is refreshed with live rates by
// refreshRates() (called by the background jobs runner and on first use).
// Live source: open.er-api.com (keyless). Rates are cached in the FxRate
// table so restarts don't lose the last known-good values.

export const CURRENCIES = [
  "USD",
  "KES",
  "NGN",
  "ZAR",
  "GHS",
  "EGP",
  "ETB",
  "RWF",
  "TZS",
  "UGX",
  "XOF",
  "MAD",
  "GBP",
  "EUR",
  "AED",
] as const;

export type Currency = (typeof CURRENCIES)[number];

// Static fallback (approximate), used until live rates load or if the
// provider is unreachable.
const FALLBACK_PER_USD: Record<Currency, number> = {
  USD: 1,
  KES: 129,
  NGN: 1540,
  ZAR: 18,
  GHS: 14.5,
  EGP: 49,
  ETB: 135,
  RWF: 1420,
  TZS: 2600,
  UGX: 3650,
  XOF: 605,
  MAD: 9.9,
  GBP: 0.79,
  EUR: 0.92,
  AED: 3.67,
};

const rates: Record<string, number> = { ...FALLBACK_PER_USD };
let lastRefresh = 0;
const TTL_MS = 12 * 60 * 60 * 1000;

export function convert(amount: number, from: string, to: string): number {
  const f = rates[from];
  const t = rates[to];
  if (!f || !t) return amount; // unknown currency: pass through
  return (amount / f) * t;
}

/**
 * Refreshes the in-memory table from the live provider (falling back to the
 * DB cache, then the static table). Never throws.
 */
export async function refreshRates(): Promise<{ source: string }> {
  if (Date.now() - lastRefresh < TTL_MS) return { source: "memory" };
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        result: string;
        rates: Record<string, number>;
      };
      if (data.result === "success" && data.rates) {
        const { db } = await import("./db");
        for (const c of CURRENCIES) {
          if (typeof data.rates[c] === "number" && data.rates[c] > 0) {
            rates[c] = data.rates[c];
            await db.fxRate.upsert({
              where: { currency: c },
              update: { perUsd: data.rates[c], fetchedAt: new Date() },
              create: { currency: c, perUsd: data.rates[c] },
            });
          }
        }
        lastRefresh = Date.now();
        return { source: "live" };
      }
    }
  } catch {
    // fall through to DB cache
  }
  try {
    const { db } = await import("./db");
    const cached = await db.fxRate.findMany();
    for (const r of cached) rates[r.currency] = r.perUsd;
    if (cached.length > 0) {
      lastRefresh = Date.now();
      return { source: "db-cache" };
    }
  } catch {}
  return { source: "static-fallback" };
}
