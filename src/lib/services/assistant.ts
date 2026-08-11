// Policy Q&A assistant. Deterministic keyword retrieval over the org's
// TravelPolicy + PerDiemRate gives plain-text answers with a cited source
// field. If OPENAI_API_KEY is set, an optional LLM is given the same policy
// document as grounding (temperature 0); a failure degrades to the keyword
// answer rather than erroring.
import { db } from "@/lib/db";

export type PolicyAnswer = {
  answer: string;
  source: string; // cited rule, e.g. "TravelPolicy.maxHotelPerNight"
};

export type PolicyContext = {
  autoApproveThreshold: number;
  maxFlightCost: number;
  maxHotelPerNight: number;
  minAdvanceDays: number;
  approvalLevels: number;
  requireInsurance: boolean;
  perDiem: { tier: number; rate: number }[];
};

export type HistoryItem = { role: "user" | "assistant"; content: string };

/** Render the org policy as a single plain-text document (LLM grounding + doc). */
export function renderPolicyDocument(ctx: PolicyContext): string {
  const tiers = [...ctx.perDiem]
    .sort((a, b) => a.tier - b.tier)
    .map((r) => `Tier ${r.tier} city daily per diem: ${r.rate}`)
    .join("\n");
  return [
    "AFRICAN TRAVELLERS OS — ORGANISATION TRAVEL POLICY",
    `Auto-approve threshold: ${ctx.autoApproveThreshold} (requests within this limit with no violations auto-approve).`,
    `Maximum flight cost: ${ctx.maxFlightCost}.`,
    `Maximum hotel cost per night: ${ctx.maxHotelPerNight}.`,
    `Minimum advance booking notice: ${ctx.minAdvanceDays} day(s).`,
    `Approval chain depth: ${ctx.approvalLevels}.`,
    `Travel insurance required: ${ctx.requireInsurance ? "yes" : "no"}.`,
    "",
    "PER DIEM RATES",
    tiers,
  ].join("\n");
}

/** Low-heat keyword matching over policy numbers. Returns null when unsure. */
export function keywordAnswer(
  q: string,
  ctx: PolicyContext,
  baseCurrency: string
): PolicyAnswer | null {
  const text = q.toLowerCase();
  const isRate = /per diem|perdiem|daily rate/.test(text);
  if (isRate) {
    const tier1 = ctx.perDiem.find((r) => r.tier === 1)?.rate;
    const tier2 = ctx.perDiem.find((r) => r.tier === 2)?.rate;
    const tier3 = ctx.perDiem.find((r) => r.tier === 3)?.rate;
    if (/tier ?1|tier one/.test(text) && tier1 !== undefined)
      return { answer: `Tier 1 city per diem is ${baseCurrency} ${tier1}/day.`, source: "PerDiemRate.tier=1" };
    if (/tier ?2|tier two/.test(text) && tier2 !== undefined)
      return { answer: `Tier 2 city per diem is ${baseCurrency} ${tier2}/day.`, source: "PerDiemRate.tier=2" };
    if (/tier ?3|tier three/.test(text) && tier3 !== undefined)
      return { answer: `Tier 3 city per diem is ${baseCurrency} ${tier3}/day.`, source: "PerDiemRate.tier=3" };
    const breakdown = ctx.perDiem
      .map((r) => `Tier ${r.tier}: ${baseCurrency} ${r.rate}/day`)
      .join(", ");
    return {
      answer: `Per diem rates in ${baseCurrency}: ${breakdown}.`,
      source: "PerDiemRate",
    };
  }

  if (/auto.?approve|threshold|under.*auto|approval limit/.test(text))
    return {
      answer: `Requests totalling ${baseCurrency} ${ctx.autoApproveThreshold} or less with no policy violations auto-approve. Above that, they go to the approval chain.`,
      source: "TravelPolicy.autoApproveThreshold",
    };

  if (/flight/.test(text))
    return {
      answer: `The maximum flight allowance is ${baseCurrency} ${ctx.maxFlightCost} per trip.`,
      source: "TravelPolicy.maxFlightCost",
    };

  if (/hotel|night|accommodation|stay/.test(text))
    return {
      answer: `The maximum hotel allowance is ${baseCurrency} ${ctx.maxHotelPerNight} per night.`,
      source: "TravelPolicy.maxHotelPerNight",
    };

  if (/advance|notice|booking|how far/.test(text))
    return {
      answer: `Trips should be booked at least ${ctx.minAdvanceDays} day(s) ahead of departure.`,
      source: "TravelPolicy.minAdvanceDays",
    };

  if (/insurance/.test(text))
    return {
      answer: ctx.requireInsurance
        ? "Travel insurance is required for every business trip."
        : "Travel insurance is not currently required, but is recommended.",
      source: "TravelPolicy.requireInsurance",
    };

  if (/approval level|chain|who approves|sign.?off/.test(text))
    return {
      answer:
        ctx.approvalLevels === 1
          ? "A single approver decides on requests above the auto-approve threshold."
          : "Requests need the line approver first, then a final ADMIN/TRAVEL_MANAGER sign-off.",
      source: "TravelPolicy.approvalLevels",
    };

  return null;
}

/**
 * Answer a policy question for an org. Keyword path first; optional LLM path
 * when OPENAI_API_KEY is set (grounded on the rendered policy document).
 */
export async function answerPolicyQuestion(
  orgId: string,
  question: string
): Promise<PolicyAnswer> {
  const org = await db.organization.findUnique({ where: { id: orgId } });
  const base = org?.baseCurrency ?? "USD";

  const [policy, rates] = await Promise.all([
    db.travelPolicy.findUnique({ where: { orgId } }),
    db.perDiemRate.findMany({ where: { orgId }, select: { tier: true, dailyRate: true } }),
  ]);
  if (!policy) {
    return {
      answer: "No travel policy is configured for this organisation yet.",
      source: "TravelPolicy",
    };
  }

  const ctx: PolicyContext = {
    autoApproveThreshold: policy.autoApproveThreshold,
    maxFlightCost: policy.maxFlightCost,
    maxHotelPerNight: policy.maxHotelPerNight,
    minAdvanceDays: policy.minAdvanceDays,
    approvalLevels: policy.approvalLevels,
    requireInsurance: policy.requireInsurance,
    perDiem: rates.map((r) => ({ tier: r.tier, rate: r.dailyRate })),
  };

  const keyword = keywordAnswer(question, ctx, base);
  if (keyword) return keyword;

  if (process.env.OPENAI_API_KEY) {
    const llm = await llmAnswer(renderPolicyDocument(ctx), question, base).catch(
      () => null
    );
    if (llm) return llm;
  }

  return {
    answer:
      "I couldn't map that to a policy rule. Try asking about per diem, flight or hotel limits, auto-approval, advance booking, insurance, or the approval chain.",
    source: "known fields",
  };
}

/** Optional grounded LLM response (temperature 0). */
async function llmAnswer(
  document: string,
  question: string,
  base: string
): Promise<PolicyAnswer | null> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0,
      messages: [
        {
          role: "system",
          content: `You are a concise travel-policy assistant. Answer ONLY from the policy document below, in ${base}. Cite the field/rule. Say "not covered" if it is not in the document.\n\n${document}`,
        },
        { role: "user", content: question },
      ],
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const text: string | undefined = data?.choices?.[0]?.message?.content;
  return text ? { answer: text.trim(), source: "LLM (grounded policy)" } : null;
}