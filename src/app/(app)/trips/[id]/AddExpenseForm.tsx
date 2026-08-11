"use client";

import { useActionState } from "react";
import { addExpense } from "@/lib/actions/expenses";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";
import { CURRENCIES } from "@/lib/fx";

const CATEGORIES = [
  "FLIGHT",
  "ACCOMMODATION",
  "GROUND_TRANSPORT",
  "MEALS",
  "VISA_FEES",
  "COMMUNICATION",
  "OTHER",
];

export function AddExpenseForm({
  tripId,
  defaultCurrency,
  attendees,
}: {
  tripId: string;
  defaultCurrency: string;
  attendees?: { id: string; name: string; self: boolean }[];
}) {
  const [state, action] = useActionState(addExpense, undefined);

  const selfAttendee = attendees?.find((a) => a.self);

  return (
    <form action={action} className="space-y-3">
      <p className="text-sm font-medium text-stone-700">Log an expense</p>
      <input type="hidden" name="tripId" value={tripId} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="category" className={labelCls}>
            Category
          </label>
          <select id="category" name="category" className={inputCls}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="amount" className={labelCls}>
            Amount
          </label>
          <input
            id="amount"
            name="amount"
            type="number"
            min={0}
            step="any"
            required
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="currency" className={labelCls}>
            Currency
          </label>
          <select
            id="currency"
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
      {attendees && attendees.length > 1 && (
        <div>
          <label htmlFor="attendeeId" className={labelCls}>
            Traveller
          </label>
          <select
            id="attendeeId"
            name="attendeeId"
            defaultValue={selfAttendee?.id ?? attendees[0].id}
            className={inputCls}
          >
            {attendees.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="taxRate" className={labelCls}>
            Tax rate (VAT, e.g. 0.16)
          </label>
          <input
            id="taxRate"
            name="taxRate"
            type="number"
            min={0}
            max={1}
            step="any"
            placeholder="0.16"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="taxSource" className={labelCls}>
            Tax type
          </label>
          <select id="taxSource" name="taxSource" className={inputCls}>
            <option value="VAT">VAT</option>
            <option value="WITHHOLDING">Withholding</option>
            <option value="NONE">None</option>
          </select>
        </div>
        <label
          htmlFor="taxInclusive"
          className="flex cursor-pointer items-end gap-2 pb-2 text-sm text-stone-600"
        >
          <input
            id="taxInclusive"
            name="taxInclusive"
            type="checkbox"
            defaultChecked
            className="h-4 w-4"
          />
          Amount is tax-inclusive
        </label>
      </div>
      <input name="note" placeholder="Note (optional)" className={inputCls} />
      <div>
        <label htmlFor="receipt" className={labelCls}>
          Receipt (optional — image or PDF, max 5 MB)
        </label>
        <input
          id="receipt"
          name="receipt"
          type="file"
          accept="image/png,image/jpeg,image/webp,application/pdf"
          className={`${inputCls} file:mr-3 file:rounded file:border-0 file:bg-brand-50 file:px-2 file:py-1 file:text-xs file:font-medium file:text-brand-700`}
        />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <SubmitButton>Add expense</SubmitButton>
    </form>
  );
}
