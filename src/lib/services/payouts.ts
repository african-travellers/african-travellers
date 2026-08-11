// PayoutProvider seam: live mobile-money rails (M-Pesa Daraja B2C, MTN MoMo)
// with a recorded MANUAL fallback. Amounts are normalized to minor units; the
// caller supplies the base-currency amount. Provider choice derives from the
// recipient's payoutMethod.
import type { PayoutMethod } from "@prisma/client";

export type PayoutRequest = {
  provider: string; // MPESA | MTN_MOMO | MANUAL
  amount: number; // whole minor units in `currency`
  currency: string;
  phone: string; // MSISDN (digits only)
  reference: string; // idempotency key (advance/reimbursement id + attempt)
  metadata?: { purpose?: string; payeeNote?: string };
};

export type PayoutResult = {
  ok: boolean;
  provider: string;
  status: "SENT" | "FAILED" | "MANUAL";
  reference?: string;
  error?: string;
};

export interface PayoutProvider {
  provider: string;
  charge(req: PayoutRequest): Promise<PayoutResult>;
}

class MpesaProvider implements PayoutProvider {
  readonly provider = "MPESA";

  async charge(req: PayoutRequest): Promise<PayoutResult> {
    const base =
      process.env.DARAJA_ENV === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke";
    const auth = Buffer.from(
      `${process.env.DARAJA_CONSUMER_KEY}:${process.env.DARAJA_CONSUMER_SECRET}`
    ).toString("base64");

    const tokenRes = await fetch(
      `${base}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!tokenRes.ok)
      return fail("MPESA", `auth ${tokenRes.status}`);
    const { access_token } = await tokenRes.json();

    const res = await fetch(`${base}/mpesa/b2c/v3/paymentrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        OriginatorConversationID: req.reference,
        InitiatorName: process.env.DARAJA_INITIATOR,
        SecurityCredential: process.env.DARAJA_SECURITY_CREDENTIAL,
        CommandID: "BusinessPayment",
        Amount: req.amount,
        PartyA: process.env.DARAJA_SHORTCODE,
        PartyB: req.phone,
        Remarks: req.metadata?.purpose ?? "Travel payout",
        QueueTimeOutURL: `${process.env.APP_URL ?? "http://localhost:3000"}/api/payments/webhook/mpesa`,
        ResultURL: `${process.env.APP_URL ?? "http://localhost:3000"}/api/payments/webhook/mpesa`,
        Occasion: "Travel",
      }),
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.ResponseCode === "0") {
      return {
        ok: true,
        provider: "MPESA",
        status: "SENT",
        reference: body.ConversationID,
      };
    }
    return fail(
      "MPESA",
      body.errorMessage ?? body.ResponseDescription ?? `HTTP ${res.status}`
    );
  }
}

class MomoProvider implements PayoutProvider {
  readonly provider = "MTN_MOMO";

  async charge(req: PayoutRequest): Promise<PayoutResult> {
    const base =
      process.env.MOMO_ENV === "production"
        ? "https://proxy.momoapi.mtn.com"
        : "https://sandbox.momodeveloper.mtn.com";
    const auth = Buffer.from(
      `${process.env.MOMO_API_USER}:${process.env.MOMO_API_KEY}`
    ).toString("base64");

    const tokenRes = await fetch(`${base}/disbursement/token/`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Ocp-Apim-Subscription-Key": process.env.MOMO_SUBSCRIPTION_KEY!,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenRes.ok) return fail("MTN_MOMO", `auth ${tokenRes.status}`);
    const { access_token } = await tokenRes.json();

    const referenceId = crypto.randomUUID();
    const res = await fetch(`${base}/disbursement/v1_0/transfer`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "X-Reference-Id": referenceId,
        "X-Target-Environment": process.env.MOMO_ENV ?? "sandbox",
        "Ocp-Apim-Subscription-Key": process.env.MOMO_SUBSCRIPTION_KEY!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: String(req.amount),
        currency: req.currency,
        externalId: req.reference,
        payee: { partyIdType: "MSISDN", partyId: req.phone },
        payerMessage: "Travel payout",
        payeeNote: req.metadata?.payeeNote ?? "African Travellers payout",
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 202) {
      return { ok: true, provider: "MTN_MOMO", status: "SENT", reference: referenceId };
    }
    return fail("MTN_MOMO", `HTTP ${res.status}`);
  }
}

class ManualProvider implements PayoutProvider {
  readonly provider = "MANUAL";
  async charge(req: PayoutRequest): Promise<PayoutResult> {
    return {
      ok: true,
      provider: "MANUAL",
      status: "MANUAL",
      reference: `Recorded ${new Date().toISOString().slice(0, 10)} — pay via ${req.provider.toLowerCase().replaceAll("_", " ")} to ${req.phone || "n/a"}`,
    };
  }
}

const PROVIDERS: Record<string, PayoutProvider> = {
  MPESA: new MpesaProvider(),
  MTN_MOMO: new MomoProvider(),
  MANUAL: new ManualProvider(),
};

function fail(provider: string, error: string): PayoutResult {
  return { ok: false, provider, status: "FAILED", error: error.slice(0, 300) };
}

/**
 * Charge a payout. providerSource maps a User.payoutMethod to a provider:
 *   MPESA / MTN_MOMO -> live provider (only when env credentials present)
 *   BANK_TRANSFER   -> MANUAL record
 * Also cleans the phone to digits.
 */
export async function chargePayout(
  providerSource: PayoutMethod | string,
  request: Omit<PayoutRequest, "provider" | "phone"> & { phone?: string }
): Promise<PayoutResult> {
  const source = String(providerSource);
  const phone = (request.phone ?? "").replace(/\D/g, "");
  let provider: string;

  const liveAvailable =
    (source === "MPESA" && process.env.DARAJA_CONSUMER_KEY) ||
    (source === "MTN_MOMO" && process.env.MOMO_SUBSCRIPTION_KEY);

  if ((source === "MPESA" || source === "MTN_MOMO") && phone && liveAvailable) {
    provider = source;
  } else {
    provider = "MANUAL"; // no creds/phone -> recorded manual payout
  }

  const impl = PROVIDERS[provider];
  try {
    const result = await impl.charge({ ...request, provider, phone });
    return result;
  } catch (e) {
    return fail(provider, String(e).slice(0, 300));
  }
}