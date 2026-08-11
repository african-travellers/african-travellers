"use client";

import { useActionState } from "react";
import { createAdvance, updateAdvance } from "@/lib/actions/advances";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";
import { CURRENCIES } from "@/lib/fx";

export type AdvanceView = {
  id: string;
  amount: number;
  currency: string;
  note?: string | null;
  status: "REQUESTED" | "APPROVED" | "REJECTED" | "PAID";
  payouts?: {
    id: string;
    provider: string;
    status: string;
    reference?: string | null;
    error?: string | null;
    createdAt: Date;
  }[];
};

const STATUS_STYLE: Record<AdvanceView["status"], string> = {
  REQUESTED: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  PAID: "bg-sky-100 text-sky-800",
  REJECTED: "bg-red-100 text-red-700",
};

const PAYOUT_STYLE: Record<string, string> = {
  SENT: "bg-emerald-100 text-emerald-800",
  MANUAL: "bg-sky-100 text-sky-800",
  FAILED: "bg-red-100 text-red-700",
  PENDING: "bg-amber-100 text-amber-800",
};

export function AdvanceSection({
  tripId,
  advances,
  defaultCurrency,
  canRequest,
  canDecide,
}: {
  tripId: string;
  advances: AdvanceView[];
  defaultCurrency: string;
  canRequest: boolean;
  canDecide: boolean;
}) {
  const [state, action] = useActionState(createAdvance, undefined);

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-stone-700">Cash advances</h2>

      {advances.length === 0 ? (
        <p className="text-sm text-stone-400">No advances requested.</p>
      ) : (
        <ul className="space-y-2.5">
          {advances.map((a) => (
            <li key={a.id} className="rounded-lg border border-stone-200 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">
                  {a.currency} {Math.round(a.amount).toLocaleString()}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[a.status]}`}
                >
                  {a.status}
                </span>
              </div>
              {a.note && <p className="mt-1 text-xs text-stone-500">{a.note}</p>}
              {a.payouts && a.payouts.length > 0 && (
                <div className="mt-2 space-y-1 border-t border-stone-100 pt-2">
                  <p className="text-xs font-medium text-stone-400">Payout history</p>
                  {a.payouts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-xs">
                      <span className="font-mono text-stone-500">
                        {p.provider}
                        {p.reference ? ` · ${p.reference.slice(0, 24)}` : ""}
                      </span>
                      <span className={`rounded-full px-1.5 py-0.5 font-medium ${PAYOUT_STYLE[p.status] ?? "bg-stone-100 text-stone-700"}`}>
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {canDecide && (a.status === "REQUESTED" || a.status === "APPROVED") && (
                <form action={updateAdvance} className="mt-2 flex gap-2">
                  <input type="hidden" name="advanceId" value={a.id} />
                  <input type="hidden" name="tripId" value={tripId} />
                  {a.status === "REQUESTED" ? (
                    <>
                      <button
                        type="submit"
                        name="decision"
                        value="APPROVED"
                        className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                      <button
                        type="submit"
                        name="decision"
                        value="REJECTED"
                        className="rounded border border-stone-300 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-stone-50"
                      >
                        Decline
                      </button>
                    </>
                  ) : (
                    <button
                      type="submit"
                      name="decision"
                      value="PAID"
                      className="rounded bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-700"
                    >
                      Mark as paid
                    </button>
                  )}
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {canRequest && (
        <form action={action} className="space-y-2 border-t border-stone-100 pt-3">
          <p className="text-xs font-medium text-stone-500">Request an advance</p>
          <input type="hidden" name="tripId" value={tripId} />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="adv-amount" className={labelCls}>
                Amount
              </label>
              <input
                id="adv-amount"
                name="amount"
                type="number"
                min={1}
                step="any"
                required
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="adv-currency" className={labelCls}>
                Currency
              </label>
              <select
                id="adv-currency"
                name="currency"
                defaultValue={defaultCurrency}
                className={inputCls}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <input name="note" placeholder="Reason (optional)" className={inputCls} />
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
          <SubmitButton>Request advance</SubmitButton>
        </form>
      )}
    </div>
  );
}
