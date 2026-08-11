import { describe, expect, it } from "vitest";
import { parseCsv, templateImportCsv } from "../src/lib/services/import";
import { prefilledRequest } from "../src/lib/services/templates";

describe("parseCsv", () => {
  it("parses a header plus rows", () => {
    const rows = parseCsv("name,email\nA,a@x.com\nB,b@x.com\n");
    expect(rows).toEqual([
      ["name", "email"],
      ["A", "a@x.com"],
      ["B", "b@x.com"],
    ]);
  });

  it("handles quoted cells and embedded commas", () => {
    const rows = parseCsv('name,note\n"A, Wanjiku","says, hi"\n');
    expect(rows).toEqual([
      ["name", "note"],
      ["A, Wanjiku", "says, hi"],
    ]);
  });

  it("handles doubled quotes inside quoted cells", () => {
    const rows = parseCsv('name\n"He said ""hi"""\n');
    expect(rows).toEqual([["name"], ['He said "hi"']]);
  });

  it("handles CRLF line endings", () => {
    const rows = parseCsv("a,b\r\n1,2\r\n");
    expect(rows).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("strips the trailing empty row from a trailing newline", () => {
    const rows = parseCsv("a\n1\n");
    expect(rows.length).toBe(2);
  });
});

describe("templateImportCsv", () => {
  it("emits the documented columns with a sample row", () => {
    const csv = templateImportCsv();
    const rows = parseCsv(csv);
    expect(rows[0]).toEqual([
      "name",
      "email",
      "role",
      "grade",
      "payoutMethod",
      "payoutPhone",
      "department",
      "managerEmail",
      "passportCountry",
      "passportExpiry",
    ]);
    expect(rows[1]).toEqual([
      "Grace Wanjiku",
      "grace@example.com",
      "TRAVELLER",
      "Analyst",
      "MPESA",
      "+254722000111",
      "Finance",
      "kira@example.com",
      "KE",
      "2030-01-15",
    ]);
  });
});

describe("prefilledRequest (templates)", () => {
  const baseTemplate = {
    id: "t1",
    orgId: "o1",
    name: "Monthly Lagos",
    purpose: "Kickoff",
    originCity: "Nairobi",
    originCountry: "KE",
    destinationCity: "Lagos",
    destinationCountry: "NG",
    destinationTier: 1,
    estFlightCost: 450,
    estHotelCost: 300,
    estGroundCost: 80,
    currency: "USD",
    defaultStartOffsetDays: 0,
    defaultDurationDays: 3,
    attendanceRoles: null,
    creatorId: "c1",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const ymd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;

  it("computes end = start + (duration - 1) days", () => {
    const from = new Date(2026, 0, 5); // Monday
    const r = prefilledRequest({ ...baseTemplate }, from);
    expect(ymd(r.startDate)).toBe("2026-01-05");
    expect(ymd(r.endDate)).toBe("2026-01-07");
  });

  it("skips weekends when walking a positive start offset", () => {
    const from = new Date(2026, 0, 5); // Monday
    const r = prefilledRequest(
      { ...baseTemplate, defaultStartOffsetDays: 1 },
      from
    );
    // +1 working day from Monday = Tuesday
    expect(ymd(r.startDate)).toBe("2026-01-06");
  });

  it("walks over a weekend boundary correctly", () => {
    const from = new Date(2026, 0, 9); // Friday
    const r = prefilledRequest(
      { ...baseTemplate, defaultStartOffsetDays: 1 },
      from
    );
    // +1 working day from Friday = Monday (skips Sat/Sun)
    expect(ymd(r.startDate)).toBe("2026-01-12");
  });

  it("carries through template costs and currency", () => {
    const r = prefilledRequest(baseTemplate, new Date(2026, 0, 5));
    expect(r.currency).toBe("USD");
    expect(r.estFlightCost).toBe(450);
    expect(r.destinationCity).toBe("Lagos");
  });
});