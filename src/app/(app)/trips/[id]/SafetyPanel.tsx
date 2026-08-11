"use client";

import { useActionState } from "react";
import {
  raiseSosAction,
  respondTripCheckin,
} from "@/lib/actions/checkins";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls } from "@/components/ui";

export function SafetyPanel({
  tripId,
  canCheckIn,
  hasOpenSos,
}: {
  tripId: string;
  canCheckIn: boolean;
  hasOpenSos: boolean;
}) {
  const [sosState, sosAction] = useActionState(raiseSosAction, undefined);

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-stone-700">Duty of care</h2>

      {canCheckIn && (
        <form action={respondTripCheckin} className="space-y-2">
          <input type="hidden" name="tripId" value={tripId} />
          <div className="flex gap-2">
            <button
              type="submit"
              name="response"
              value="OK"
              className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              I&apos;m safe
            </button>
            <button
              type="submit"
              name="response"
              value="NEEDS_HELP"
              className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-600"
            >
              Need help
            </button>
          </div>
          <p className="text-xs text-stone-400">
            Confirms your next scheduled check-in. &quot;Need help&quot; raises an
            SOS and notifies your emergency contact + travel managers.
          </p>
        </form>
      )}

      {!hasOpenSos && (
        <form action={sosAction} className="space-y-2 border-t border-stone-100 pt-3">
          <input type="hidden" name="tripId" value={tripId} />
          <input
            name="detail"
            placeholder="What's happening? (optional)"
            className={inputCls}
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            Raise SOS
          </button>
          {sosState?.error && (
            <p className="text-sm text-red-600">{sosState.error}</p>
          )}
          {sosState?.success && (
            <p className="text-sm text-emerald-600">{sosState.success}</p>
          )}
        </form>
      )}
    </div>
  );
}