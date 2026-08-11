import { describe, expect, it, vi } from "vitest";
import {
  computeTaxFields,
  buildJournalRows,
  renderJournalCsv,
  renderQuickBooksCsv,
} from "../src/lib/services/accounting";

vi.mock("../src/lib/db", () => ({
  db: {
    glMapping: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "m1",
          orgId: "o1",
          category: "FLIGHT",
          glAccount: "6210",
          glDescription: null,
          departmentId: null,
        },
      ]),
    },
  },
}));

describe("computeTaxFields", () => {
  it("splits a tax-inclusive amount into net + tax", () => {
    // 116 USD at 16% inclusive: net 100, tax 16.
    const r = computeTaxFields(116, "USD", "USD", 0.16, true);
    expect(r.taxAmount).toBeCloseTo(16, 6);
    expect(r.netAmount).toBeCloseTo(100, 6);
    expect(r.grossAmount).toBeCloseTo(116, 6);
  });

  it("computes tax when the amount excludes tax", () => {
    const r = computeTaxFields(100, "USD", "USD", 0.075, false);
    expect(r.netAmount).toBeCloseTo(100, 6);
    expect(r.taxAmount).toBeCloseTo(7.5, 6);
    expect(r.grossAmount).toBeCloseTo(107.5, 6);
  });

  it("returns gross with zero tax when no rate is given", () => {
    const r = computeTaxFields(500, "KES", "USD", null, true);
    expect(r.taxAmount).toBe(0);
    expect(r.netAmount).toBeCloseTo(r.grossAmount, 6);
  });
});

describe("buildJournalRows", () => {
  it("builds rows with GL account and net/tax from converted amounts", async () => {
    const rows = await buildJournalRows(
      "o1",
      "USD",
      [
        {
          id: "e1",
          category: "FLIGHT",
          amount: 116,
          currency: "USD",
          convertedAmount: 1000,
          taxAmount: 100,
          taxRate: 0.1,
          taxInclusive: true,
          createdAt: new Date("2026-01-10T08:00:00Z"),
          reportId: null,
          tripId: "t1",
          user: { department: { name: "Sales", glCode: "6100" } },
        },
      ]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].glAccount).toBe("6210");
    expect(rows[0].glCode).toBe("6100");
    expect(rows[0].department).toBe("Sales");
    expect(rows[0].amountBase).toBe(900); // 1000 gross - 100 tax
    expect(rows[0].taxBase).toBe(100);
  });

  it("returns zero rows for empty input", async () => {
    const rows = await buildJournalRows("o1", "USD", []);
    expect(rows).toHaveLength(0);
  });
});

describe("csv rendering", () => {
  const rows = [
    {
      date: "2026-01-10",
      category: "FLIGHT",
      department: "Sales",
      glAccount: "6210",
      glCode: "6100",
      amountBase: 900,
      taxBase: 100,
      reportId: null,
      tripId: "t1",
    },
  ];

  it("renders journal CSV with GL and tax columns", () => {
    const csv = renderJournalCsv(rows);
    expect(csv).toContain("GL account");
    expect(csv).toContain("FLIGHT");
    expect(csv).toContain("6210");
    expect(csv).toContain("900");
    expect(csv).toContain("100");
  });

  it("renders QuickBooks column layout", () => {
    const csv = renderQuickBooksCsv(rows);
    expect(csv).toContain("Date");
    expect(csv).toContain("Account");
    expect(csv).toContain("Sales");
  });
});