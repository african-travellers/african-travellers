import { describe, expect, it } from "vitest";
import {
  keywordAnswer,
  renderPolicyDocument,
} from "../src/lib/services/assistant";
import type { PolicyContext } from "../src/lib/services/assistant";

const ctx: PolicyContext = {
  autoApproveThreshold: 500,
  maxFlightCost: 1500,
  maxHotelPerNight: 200,
  minAdvanceDays: 3,
  approvalLevels: 1,
  requireInsurance: true,
  perDiem: [
    { tier: 1, rate: 120 },
    { tier: 2, rate: 80 },
    { tier: 3, rate: 60 },
  ],
};

describe("keywordAnswer", () => {
  it("answers per-diem questions by tier", () => {
    const a = keywordAnswer("What is the per diem for Tier 1 cities?", ctx, "KES")!;
    expect(a.answer).toContain("120");
    expect(a.answer).toContain("KES");
    expect(a.source).toBe("PerDiemRate.tier=1");
  });

  it("lists all tiers without a specific one", () => {
    const a = keywordAnswer("per diem rates?", ctx, "USD")!;
    expect(a.answer).toContain("Tier 1");
    expect(a.answer).toContain("Tier 2");
    expect(a.answer).toContain("Tier 3");
  });

  it("answers auto-approve threshold", () => {
    const a = keywordAnswer("What is the auto approval limit?", ctx, "USD")!;
    expect(a.answer).toContain("500");
    expect(a.source).toBe("TravelPolicy.autoApproveThreshold");
  });

  it("answers flight, hotel, advance and insurance questions", () => {
    expect(keywordAnswer("flight limit?", ctx, "USD")!.answer).toContain("1500");
    expect(keywordAnswer("what is the hotel cap?", ctx, "USD")!.answer).toContain("200");
    expect(keywordAnswer("how far ahead must I book?", ctx, "USD")!.answer).toContain("3");
    expect(keywordAnswer("is insurance required?", ctx, "USD")!.answer).toContain(
      "required"
    );
  });

  it("returns null for unrelated questions", () => {
    expect(keywordAnswer("where is the office canteen?", ctx, "USD")).toBeNull();
    expect(keywordAnswer("", ctx, "USD")).toBeNull();
  });
});

describe("renderPolicyDocument", () => {
  it("renders a grounded document with the key numbers and per diem", () => {
    const doc = renderPolicyDocument(ctx);
    expect(doc).toContain("Tier 1 city daily per diem: 120");
    expect(doc).toContain("Auto-approve threshold: 500");
    expect(doc).toContain("Maximum hotel cost per night: 200");
    expect(doc).toContain("Travel insurance required: yes");
  });
});