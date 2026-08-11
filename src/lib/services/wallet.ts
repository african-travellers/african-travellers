// Wallet/in-itinerary passes. The mobile app shows "Add to Wallet" for
// APPROVED trips with a booking; this service builds the payload the device
// (or the web fallback) can present. Native .pkpass / Android boarding-pass
// intent generation is intentionally deferred — the server returns a signed
// JSON payload plus a stable itinerary URL, keeping the mobile app
// app-agnostic (spec: "no native pass lib on server unless needed").
import { createHmac, timingSafeEqual } from "crypto";

const PASS_SECRET =
  process.env.PASS_SIGNING_SECRET ?? "dev-pass-signing-secret";

export type TripPassInput = {
  tripId: string;
  orgId: string;
  requesterName: string;
  originCity: string;
  originCountry: string;
  destinationCity: string;
  destinationCountry: string;
  startDate: Date;
  endDate: Date;
  insuranceRef?: string | null;
  emergencyContact?: string | null;
  booking?: {
    reference: string;
    summary: string;
    provider: string;
    kind: string;
    status: string;
  } | null;
};

export type TripPass = {
  passId: string;
  type: "BOARDING";
  tripId: string;
  requesterName: string;
  route: { from: string; to: string };
  dates: { start: string; end: string };
  insuranceRef: string | null;
  emergencyContact: string | null;
  boarding: { reference: string; summary: string } | null;
  signature: string;
  itineraryUrl: string;
  issuedAt: string;
};

/** Signed, tamper-evident pass payload. */
export function buildTripPass(input: TripPassInput): TripPass {
  const payload = {
    passId: `pass:${input.tripId}`,
    type: "BOARDING",
    tripId: input.tripId,
    requesterName: input.requesterName,
    route: {
      from: `${input.originCity}, ${input.originCountry}`,
      to: `${input.destinationCity}, ${input.destinationCountry}`,
    },
    dates: {
      start: input.startDate.toISOString(),
      end: input.endDate.toISOString(),
    },
    insuranceRef: input.insuranceRef ?? null,
    emergencyContact: input.emergencyContact ?? null,
    boarding:
      input.booking?.status === "BOOKED"
        ? { reference: input.booking.reference, summary: input.booking.summary }
        : null,
    itineraryUrl: `/trips/${input.tripId}/itinerary`,
    issuedAt: new Date().toISOString(),
  };

  const signature = hmacFor(JSON.stringify(payload)).toString("base64");

  return { ...payload, signature } as TripPass;
}

function hmacFor(payload: string) {
  return createHmac("sha256", PASS_SECRET).update(payload).digest();
}

/**
 * Returns the HMAC hash for cross-device verification of the pass payload
 * (used by the mobile app to sanity check it wasn't tampered with).
 */
export function verifyPassSignature(payload: string, sig: string): boolean {
  const expected = hmacFor(payload);
  const provided = Buffer.from(sig, "base64");
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}