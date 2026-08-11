import { describe, expect, it } from "vitest";
import { chargePayout } from "../src/lib/services/payouts";
import { computeSettlement } from "../src/lib/services/reconciliation";

describe("chargePayout provider selection", () => {
  const req = {
    amount: 10000,
    currency: "KES",
    reference: "reim:abc:1",
  };

  it("routes BANK_TRANSFER to the manual fallback", async () => {
    const r = await chargePayout("BANK_TRANSFER", { ...req, phone: "+254 722 000 111" });
    expect(r.provider).toBe("MANUAL");
    expect(r.status).toBe("MANUAL");
    expect(r.ok).toBe(true);
  });

  it("routes MPESA to manual when no creds are configured", async () => {
    const r = await chargePayout("MPESA", { ...req, phone: "+254 722 000 111" });
    // Without DARAJA_* env vars the seam must not throw or hit the network.
    expect(r.provider).toBe("MANUAL");
    expect(r.status).toBe("MANUAL");
  });

  it("routes MPESA to manual when the phone is absent", async () => {
    const r = await chargePayout("MPESA", { ...req, phone: "" });
    expect(r.provider).toBe("MANUAL");
  });

  it("normalizes phone input to digits", async () => {
    // Spies are overkill here: the manual provider records the normalized phone.
    const r = await chargePayout("MPESA", {
      ...req,
      phone: "(+254) 722-000-111",
    });
    expect(r.provider).toBe("MANUAL");
    expect(r.reference).toContain("254722000111");
  });

  it("keeps a SENT result when a live provider is genuinely configured", async () => {
    // Guard the real-network path behind env presence; simulate by temporarily
    // setting creds and monkey-patching fetch.
    const original = process.env.DARAJA_CONSUMER_KEY;
    process.env.DARAJA_CONSUMER_KEY = "k";
    process.env.DARAJA_CONSUMER_SECRET = "s";
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ access_token: "tok" }), { status: 200 })) as typeof fetch;

    try {
      let b2cCalled = false;
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("oauth")) {
          return new Response(JSON.stringify({ access_token: "tok" }), { status: 200 });
        }
        b2cCalled = true;
        return new Response(
          JSON.stringify({ ResponseCode: "0", ConversationID: "AG_2026_0001" }),
          { status: 200 }
        );
      }) as typeof fetch;

      const r = await chargePayout("MPESA", { ...req, phone: "254722000111" });
      expect(r.provider).toBe("MPESA");
      expect(r.status).toBe("SENT");
      expect(r.reference).toBe("AG_2026_0001");
      expect(b2cCalled).toBe(true);
    } finally {
      globalThis.fetch = realFetch;
      if (original) process.env.DARAJA_CONSUMER_KEY = original;
      else delete process.env.DARAJA_CONSUMER_KEY;
      delete process.env.DARAJA_CONSUMER_SECRET;
    }
  });
});

describe("settlement", () => {
  it("reconciles spend against paid advances", () => {
    const s = computeSettlement(
      "KES",
      [{ amount: 10, currency: "USD" }, { amount: 500, currency: "KES" }],
      [
        { amount: 1000, currency: "USD", status: "PAID" },
        { amount: 2000, currency: "KES", status: "REQUESTED" },
      ]
    );
    expect(s.advancesPaid).toBeGreaterThan(0);
    expect(s.balance).toBe(s.actualSpend - s.advancesPaid);
  });
});