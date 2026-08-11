"use client";

import { useActionState } from "react";
import {
  createVisaApplicationAction,
  updateVisaApplicationAction,
} from "@/lib/actions/visa-applications";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

const VISA_STATUSES = [
  "NOT_STARTED",
  "DOCUMENTS_GATHERED",
  "SUBMITTED",
  "BIOMETRIC",
  "PROCESSING",
  "APPROVED",
  "REFUSED",
  "ISSUED",
  "PICKUP",
] as const;

export type VisaApplicationView = {
  id: string;
  fromCountry: string;
  toCountry: string;
  status: string;
  expectedAt?: string | null;
  embassy?: string | null;
};

const STATUS_COLORS: Record<string, string> = {
  NOT_STARTED: "bg-stone-100 text-stone-600",
  DOCUMENTS_GATHERED: "bg-sky-100 text-sky-700",
  SUBMITTED: "bg-blue-100 text-blue-700",
  BIOMETRIC: "bg-indigo-100 text-indigo-700",
  PROCESSING: "bg-violet-100 text-violet-700",
  APPROVED: "bg-emerald-100 text-emerald-700",
  PICKUP: "bg-emerald-100 text-emerald-700",
  ISSUED: "bg-emerald-100 text-emerald-700",
  REFUSED: "bg-red-100 text-red-700",
};

export function VisaApplicationPanel({
  from,
  to,
  applications,
  userId,
}: {
  from: string;
  to: string;
  applications: VisaApplicationView[];
  userId: string;
}) {
  const [createState, createAction] = useActionState(createVisaApplicationAction, undefined);
  const [updateState, updateAction] = useActionState(updateVisaApplicationAction, undefined);

  const corridorApps = applications.filter(
    (a) => a.fromCountry === from && a.toCountry === to
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-stone-700">My visa applications</h2>
        {corridorApps.length > 0 && (
          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
            {corridorApps.length} for this corridor
          </span>
        )}
      </div>

      {corridorApps.length === 0 ? (
        <p className="text-sm text-stone-400">
          No application tracked for {from} → {to} yet.
        </p>
      ) : (
        <ul className="space-y-2">
          {corridorApps.map((a) => (
            <li key={a.id} className="rounded-lg border border-stone-200 p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">
                  {a.fromCountry} → {a.toCountry}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    STATUS_COLORS[a.status] ?? "bg-stone-100 text-stone-600"
                  }`}
                >
                  {a.status.replaceAll("_", " ")}
                </span>
              </div>
              {a.expectedAt && (
                <p className="mt-1 text-xs text-stone-500">
                  Expected decision: {new Date(a.expectedAt).toDateString()}
                </p>
              )}
              <form action={updateAction} className="mt-2 flex gap-2">
                <input type="hidden" name="id" value={a.id} />
                <select name="status" defaultValue={a.status} className={inputCls}>
                  {VISA_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
                <SubmitButton className="rounded-lg bg-stone-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800">
                  Update
                </SubmitButton>
              </form>
              {updateState?.error && (
                <p className="mt-1 text-xs text-red-600">{updateState.error}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      <form action={createAction} className="space-y-3 border-t border-stone-100 pt-3">
        <input type="hidden" name="fromCountry" value={from} />
        <input type="hidden" name="toCountry" value={to} />
        <input type="hidden" name="userId" value={userId} />
        <div>
          <label htmlFor="expectedAt" className={labelCls}>
            Expected decision date (optional)
          </label>
          <input id="expectedAt" name="expectedAt" type="date" className={inputCls} />
        </div>
        <div>
          <label htmlFor="notes" className={labelCls}>
            Notes (embassy, application ref, …)
          </label>
          <input id="notes" name="notes" className={inputCls} />
        </div>
        {createState?.error && <p className="text-sm text-red-600">{createState.error}</p>}
        {createState?.success && <p className="text-sm text-emerald-600">{createState.success}</p>}
        <SubmitButton>Track application</SubmitButton>
      </form>
    </div>
  );
}