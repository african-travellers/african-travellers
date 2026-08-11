"use client";

import { useActionState } from "react";
import { updateTripInsurance } from "@/lib/actions/duty-of-care";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

export function InsuranceForm({
  tripId,
  provider,
  reference,
  required,
}: {
  tripId: string;
  provider: string | null;
  reference: string | null;
  required: boolean;
}) {
  const [state, action] = useActionState(updateTripInsurance, undefined);

  return (
    <form action={action} className="space-y-2">
      <p className="text-sm font-medium text-stone-700">Travel insurance</p>
      {reference ? (
        <p className="text-xs text-stone-400">Update the details if they changed.</p>
      ) : (
        <p className="text-xs text-stone-400">
          {required
            ? "Required by policy before departure."
            : "Record your travel insurance details."}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="insuranceProvider" className={labelCls}>
            Provider
          </label>
          <input
            id="insuranceProvider"
            name="insuranceProvider"
            className={inputCls}
            defaultValue={provider ?? ""}
            placeholder="e.g. AIG Global Assist"
          />
        </div>
        <div>
          <label htmlFor="insuranceReference" className={labelCls}>
            Policy/reference
          </label>
          <input
            id="insuranceReference"
            name="insuranceReference"
            className={inputCls}
            defaultValue={reference ?? ""}
            placeholder="e.g. AT-12345"
            required
          />
        </div>
      </div>
      <input type="hidden" name="tripId" value={tripId} />
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}
      <SubmitButton>Save insurance</SubmitButton>
    </form>
  );
}