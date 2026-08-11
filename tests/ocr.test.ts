import { afterEach, describe, expect, it } from "vitest";
import { parseReceiptText, ocrEnabled } from "../src/lib/services/ocr";

describe("parseReceiptText (mock OCR)", () => {
  it("extracts merchant, date, total and currency from a plain receipt", () => {
    const text = `
      Sunbird Hotel & Suites
      *** Receipt ***
      Date: 14/03/2026
      Room nights: 2
      -----------------
      Total: 184.00
      KES
    `;
    const extract = parseReceiptText(text);
    expect(extract.merchant).toContain("Sunbird Hotel");
    expect(extract.date).toBe("2026-03-14");
    expect(extract.total).toBeCloseTo(184, 6);
    expect(extract.currency).toBe("KES");
    expect(extract.category).toBe("ACCOMMODATION");
  });

  it("falls back to the largest amount when no total line exists", () => {
    const text = `Zebra Café\n2026-03-14\nMeal 32.50\nService 2.00`;
    const extract = parseReceiptText(text);
    expect(extract.total).toBe(32.5);
    expect(extract.date).toBe("2026-03-14");
    expect(extract.category).toBe("MEALS");
  });

  it("handles ISO date-first and dollar amounts", () => {
    const text = `Premier Airlines\n2026-04-02\nFare\nDollar $420.00 USD`;
    const extract = parseReceiptText(text);
    expect(extract.merchant).toBe("Premier Airlines");
    expect(extract.date).toBe("2026-04-02");
    expect(extract.total).toBeCloseTo(420, 6);
    expect(extract.currency).toBe("USD");
    expect(extract.category).toBe("FLIGHT");
  });

  it("returns no fields for an empty or binary-looking receipt", () => {
    expect(parseReceiptText("")).toEqual({});
    expect(parseReceiptText("\n\n")).toEqual({});
  });
});

describe("ocrEnabled", () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = original;
  });

  it("is disabled by default (no provider/key configured)", () => {
    delete process.env.OCR_PROVIDER;
    delete process.env.OCR_API_KEY;
    expect(ocrEnabled()).toBe(false);
  });

  it("enables when OCR_PROVIDER is set", () => {
    process.env.OCR_PROVIDER = "mock";
    expect(ocrEnabled()).toBe(true);
  });
});