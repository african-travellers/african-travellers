import { describe, expect, it } from "vitest";
import {
  buildTripPass,
  verifyPassSignature,
} from "../src/lib/services/wallet";

const input = {
  tripId: "trip_1",
  orgId: "o1",
  requesterName: "Grace Wanjiku",
  originCity: "Nairobi",
  originCountry: "KE",
  destinationCity: "Lagos",
  destinationCountry: "NG",
  startDate: new Date(2026, 2, 10),
  endDate: new Date(2026, 2, 12),
  insuranceRef: "AXA-7741",
  emergencyContact: "Jane +254 700 000000",
  booking: {
    reference: "KQ512-ABC",
    summary: "KQ 512 A→B 08:40 direct",
    provider: "MOCK",
    kind: "FLIGHT",
    status: "BOOKED",
  },
};

describe("wallet trip pass", () => {
  it("builds a signed boarding pass", () => {
    const pass = buildTripPass(input);
    expect(pass.type).toBe("BOARDING");
    expect(pass.tripId).toBe("trip_1");
    expect(pass.boarding?.reference).toBe("KQ512-ABC");
    expect(pass.signature.length).toBeGreaterThan(0);
  });

  it("drops the boarding block for non-booked flights", () => {
    const pass = buildTripPass({ ...input, booking: { ...input.booking!, status: "CANCELLED" } });
    expect(pass.boarding).toBeNull();
  });

  it("verifies an unmodified signature", () => {
    const pass = buildTripPass(input);
    const body = JSON.stringify({
      passId: pass.passId,
      type: pass.type,
      tripId: pass.tripId,
      requesterName: pass.requesterName,
      route: pass.route,
      dates: pass.dates,
      insuranceRef: pass.insuranceRef,
      emergencyContact: pass.emergencyContact,
      boarding: pass.boarding,
      itineraryUrl: pass.itineraryUrl,
      issuedAt: pass.issuedAt,
    });
    expect(verifyPassSignature(body, pass.signature)).toBe(true);
  });

  it("rejects a tampered payload", () => {
    const pass = buildTripPass(input);
    const body = JSON.stringify({
      passId: pass.passId,
      type: pass.type,
      tripId: pass.tripId,
      requesterName: "Hackerson",
      route: pass.route,
      dates: pass.dates,
      insuranceRef: pass.insuranceRef,
      emergencyContact: pass.emergencyContact,
      boarding: pass.boarding,
      itineraryUrl: pass.itineraryUrl,
      issuedAt: pass.issuedAt,
    });
    expect(verifyPassSignature(body, pass.signature)).toBe(false);
  });
});