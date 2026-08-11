"use client";

import { useActionState } from "react";
import { askPolicyQuestion } from "@/lib/actions/assistant";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls } from "@/components/ui";

/** Small "Ask the policy" box reused on the policy page and trip form. */
export function PolicyAskBox() {
  const [state, action] = useActionState(askPolicyQuestion, undefined);

  return (
    <div>
      <form action={action} className="flex gap-2">
        <input
          name="question"
          placeholder='e.g. "What is the per diem for Tier 1 cities?" or "What&apos;s the hotel cap?"'
          className={inputCls}
        />
        <SubmitButton>Ask</SubmitButton>
      </form>
      {state?.error && (
        <p className="mt-2 text-sm text-red-600">{state.error}</p>
      )}
      {state?.answer && (
        <div className="mt-3 rounded-lg border border-brand-100 bg-brand-50 p-3">
          <p className="text-sm text-stone-700">{state.answer}</p>
          <p className="mt-1 text-xs text-stone-400">
            Source: {state.source}
          </p>
        </div>
      )}
    </div>
  );
}