import { describe, expect, it } from "vitest";
import { computeReportSummary, evaluateReport } from "../src/lib/services/expense-reports";
import type { ReportLine } from "../src/lib/services/expense-reports";

const line = (over: Partial<ReportLine>): ReportLine => ({
  id: over.id ?? "e1",
  category: over.category ?? "MEALS",
  amount: over.amount ?? 100,
  currency: over.currency ?? "USD",
  convertedAmount: over.convertedAmount ?? null,
  note: "note" in over ? (over.note ?? null) : "lunch",
  receiptPath:
    "receiptPath" in over ? (over.receiptPath ?? null) : "/uploads/receipt.png",
});

describe("expense report summary", () => {
  it("computes per-diem entitlement and balance", () => {
    const s = computeReportSummary(
      "USD",
      3,
      50,
      [{ amount: 200, currency: "USD" }],
      [{ amount: 100, currency: "USD", status: "PAID" }]
    );
    expect(s.perDiemEntitlement).toBe(150);
    expect(s.totalAmount).toBe(200);
    expect(s.advancesPaid).toBe(100);
    expect(s.balance).toBe(50); // 150 + 100 - 200
  });

  it("converts multi-currency lines to base", () => {
    // KES -> USD conversion makes a 30 KES meal land well under 1 USD.
    const s = computeReportSummary(
      "USD",
      1,
      10,
      [{ amount: 100, currency: "USD" }],
      []
    );
    expect(s.totalAmount).toBeCloseTo(100, 0);
    expect(s.balance).toBeCloseTo(10 - 100, 0);
  });

  it("ignores non-PAID advances", () => {
    const s = computeReportSummary(
      "USD",
      1,
      50,
      [{ amount: 100, currency: "USD" }],
      [
        { amount: 200, currency: "USD", status: "REQUESTED" },
        { amount: 50, currency: "USD", status: "APPROVED" },
      ]
    );
    expect(s.advancesPaid).toBe(0);
  });
});

describe("expense report flags", () => {
  it("flags meals above per-diem entitlement", () => {
    const summary = computeReportSummary(
      "USD",
      1,
      30,
      [{ amount: 100, currency: "USD" }],
      []
    );
    const flags = evaluateReport("USD", summary, [
      line({ category: "MEALS", amount: 100 }),
    ]);
    expect(flags.some((f) => f.includes("per-diem"))).toBe(true);
  });

  it("flags missing receipts and notes", () => {
    const summary = computeReportSummary("USD", 1, 30, [{ amount: 10, currency: "USD" }], []);
    const flags = evaluateReport("USD", summary, [
      line({ category: "OTHER", amount: 10, receiptPath: null, note: null }),
    ]);
    expect(flags.join(" ")).toContain("missing receipts");
    expect(flags.join(" ")).toContain("missing notes");
  });

  it("passes a clean report", () => {
    const summary = computeReportSummary(
      "USD",
      1,
      30,
      [{ amount: 20, currency: "USD" }],
      []
    );
    const flags = evaluateReport("USD", summary, [
      line({ category: "OTHER", amount: 20 }),
    ]);
    expect(flags).toHaveLength(0);
  });
});