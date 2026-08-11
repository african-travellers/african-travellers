import { describe, expect, it } from "vitest";
import { expiryAlertBuckets, passportValidityWarnings } from "../src/lib/services/documents";

const day = 24 * 60 * 60 * 1000;
const now = new Date("2026-05-01T00:00:00Z");

describe("corridor passport compatibility", () => {
  it("clears when passport valid 6 months past return", () => {
    const endDate = new Date(now.getTime() + 10 * day);
    const passport = { expiryDate: new Date(endDate.getTime() + 200 * day) };
    expect(passportValidityWarnings(now, passport, endDate)).toEqual([]);
  });

  it("warns when passport expires inside the 6-month window", () => {
    const endDate = new Date(now.getTime() + 10 * day);
    // only 3 months validity past return
    const passport = { expiryDate: new Date(endDate.getTime() + 90 * day) };
    expect(passportValidityWarnings(now, passport, endDate).length).toBe(1);
  });

  it("warns when no passport is on file", () => {
    expect(passportValidityWarnings(now, undefined, new Date())).toHaveLength(1);
  });
});

describe("document expiry alert bucketing", () => {
  it("produces no bucket beyond 90 days", () => {
    expect(expiryAlertBuckets(now, new Date(now.getTime() + 120 * day))).toEqual([]);
  });

  it("alerts in the 90-day window", () => {
    const exp = new Date(now.getTime() + 88 * day);
    const buckets = expiryAlertBuckets(now, exp);
    expect(buckets.map((b) => b.bucket)).toEqual(["90"]);
  });

  it("alerts in the 60-day window", () => {
    const exp = new Date(now.getTime() + 45 * day);
    expect(expiryAlertBuckets(now, exp).map((b) => b.bucket)).toEqual(["60"]);
  });

  it("alerts in the 30-day window", () => {
    const exp = new Date(now.getTime() + 12 * day);
    expect(expiryAlertBuckets(now, exp).map((b) => b.bucket)).toEqual(["30"]);
  });

  it("alerts on and after expiry (bucket 0)", () => {
    expect(expiryAlertBuckets(now, now).map((b) => b.bucket)).toEqual(["0"]);
    expect(
      expiryAlertBuckets(now, new Date(now.getTime() - 3 * day)).map((b) => b.bucket)
    ).toEqual(["0"]);
  });

  it("approximately matches 6-month passport validity window", () => {
    // Passport valid 5 months = inside the 6-month corridor rule -> 30-day bucket math still works
    const exp = new Date(now.getTime() + 150 * day);
    expect(expiryAlertBuckets(now, exp)).toEqual([]);
  });
});