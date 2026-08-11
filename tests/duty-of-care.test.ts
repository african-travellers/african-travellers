import { describe, expect, it } from "vitest";
import {
  buildCheckinSchedule,
  advisoryBlocksAutoApprove,
  insuranceWarning,
} from "../src/lib/services/duty-of-care";
import { applyAmendmentPatch } from "../src/lib/services/amendments";

const at = (iso: string) => new Date(iso);

const baseTrip = {
  startDate: at("2026-05-01T08:00:00Z"),
  endDate: at("2026-05-04T17:00:00Z"),
  destinationCity: "Nairobi",
  destinationCountry: "KE",
  estFlightCost: 500,
  estHotelCost: 300,
  estGroundCost: 100,
};

describe("check-in scheduling", () => {
  it("generates START, daily and END for a 3-day trip", () => {
    const s = buildCheckinSchedule({
      tripId: "t1",
      startDate: at("2026-05-01T08:00:00Z"),
      endDate: at("2026-05-04T17:00:00Z"), // 3 nights / 3 days
      intervalDays: 1,
    });
    expect(s[0].scheduleKey).toBe("START");
    expect(s.at(-1)?.scheduleKey).toBe("END");
    expect(s.map((x) => x.scheduleKey)).toContain("DAY_1");
  });

  it("single-day trip = START + END only", () => {
    const s = buildCheckinSchedule({
      tripId: "t1",
      startDate: at("2026-05-01T08:00:00Z"),
      endDate: at("2026-05-01T17:00:00Z"),
      intervalDays: 1,
    });
    expect(s).toHaveLength(2);
  });

  it("respects intervalDays greater than trip length", () => {
    const s = buildCheckinSchedule({
      tripId: "t1",
      startDate: at("2026-05-01T08:00:00Z"),
      endDate: at("2026-05-03T17:00:00Z"),
      intervalDays: 7,
    });
    expect(s).toHaveLength(2); // just START and END
  });
});

describe("advisory gating", () => {
  const policy = { blockHighRiskDestinations: true };

  it("blocks auto-approval for RED when policy set", () => {
    expect(advisoryBlocksAutoApprove({ level: "RED" }, policy)).toBe(true);
    expect(advisoryBlocksAutoApprove({ level: "ORANGE" }, policy)).toBe(true);
  });

  it("does not block for GREEN/YELLOW or when disabled", () => {
    expect(advisoryBlocksAutoApprove({ level: "YELLOW" }, policy)).toBe(false);
    expect(advisoryBlocksAutoApprove({ level: "RED" }, { blockHighRiskDestinations: false })).toBe(false);
    expect(advisoryBlocksAutoApprove(null, policy)).toBe(false);
  });
});

describe("insurance warning", () => {
  it("warns when requireInsurance and no reference", () => {
    expect(insuranceWarning({ insuranceReference: null }, { requireInsurance: true })).toBeTruthy();
  });

  it("no warning when reference present or insurance not required", () => {
    expect(insuranceWarning({ insuranceReference: "POL-123" }, { requireInsurance: true })).toBeNull();
    expect(insuranceWarning({ insuranceReference: null }, { requireInsurance: false })).toBeNull();
  });
});

describe("amendment application", () => {
  it("applies a DATES amendment", () => {
    const patch = applyAmendmentPatch(baseTrip, "DATES", "2026-06-01|2026-06-05");
    expect(patch.startDate).toEqual(at("2026-06-01T00:00:00.000Z"));
    expect(patch.endDate).toEqual(at("2026-06-05T00:00:00.000Z"));
  });

  it("applies a DESTINATION amendment and clears advisory ack", () => {
    const patch = applyAmendmentPatch(baseTrip, "DESTINATION", "Accra|gh");
    expect(patch.destinationCity).toBe("Accra");
    expect(patch.destinationCountry).toBe("GH");
    expect(patch.advisoryAckAt).toBeNull();
  });

  it("applies a COSTS amendment preserving untouched legs", () => {
    const patch = applyAmendmentPatch(baseTrip, "COSTS", "700||120");
    expect(patch.estFlightCost).toBe(700);
    expect(patch.estHotelCost).toBe(baseTrip.estHotelCost);
    expect(patch.estGroundCost).toBe(120);
  });

  it("returns empty patch for unknown fields", () => {
    expect(applyAmendmentPatch(baseTrip, "OTHER", "anything")).toEqual({});
  });
});