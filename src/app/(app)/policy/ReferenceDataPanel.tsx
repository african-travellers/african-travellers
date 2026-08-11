"use client";

import { useActionState } from "react";
import {
  deleteAdvisory,
  upsertAdvisory,
  upsertCountryHealth,
} from "@/lib/actions/reference-data";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

export type AdvisoryView = {
  country: string;
  level: string;
  headline: string;
  detail?: string | null;
};

export type HealthView = {
  country: string;
  vaccinations?: string | null;
  malariaRisk: boolean;
  notes?: string | null;
};

export function ReferenceDataPanel({
  advisories,
  health,
  canEdit,
}: {
  advisories: AdvisoryView[];
  health: HealthView[];
  canEdit: boolean;
}) {
  const [advState, advAction] = useActionState(upsertAdvisory, undefined);
  const [delState, delAction] = useActionState(deleteAdvisory, undefined);
  const [healthState, healthAction] = useActionState(upsertCountryHealth, undefined);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="mb-2 text-sm font-semibold text-stone-700">
          Destination advisories
        </h2>
        {advisories.length === 0 ? (
          <p className="text-sm text-stone-400">
            No advisories — all destinations treated as GREEN.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {advisories.map((a) => (
              <li key={a.country} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div>
                  <p className="font-medium">
                    {a.country}{" "}
                    <span
                      className={`ml-1 rounded px-1.5 py-0.5 text-xs font-semibold ${
                        a.level === "RED"
                          ? "bg-red-100 text-red-700"
                          : a.level === "ORANGE"
                            ? "bg-orange-100 text-orange-700"
                            : a.level === "YELLOW"
                              ? "bg-yellow-100 text-yellow-700"
                              : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {a.level}
                    </span>
                  </p>
                  <p className="text-xs text-stone-500">{a.headline}</p>
                </div>
                {canEdit && (
                  <form action={delAction}>
                    <input type="hidden" name="country" value={a.country} />
                    <button
                      type="submit"
                      className="text-xs font-medium text-stone-400 hover:text-red-600"
                    >
                      Remove
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <form action={advAction} className="mt-3 space-y-3 border-t border-stone-100 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="adv-country" className={labelCls}>
                  Country (ISO-2)
                </label>
                <input id="adv-country" name="country" required className={inputCls} placeholder="NG" />
              </div>
              <div>
                <label htmlFor="adv-level" className={labelCls}>
                  Level
                </label>
                <select id="adv-level" name="level" className={inputCls}>
                  <option value="GREEN">GREEN</option>
                  <option value="YELLOW">YELLOW</option>
                  <option value="ORANGE">ORANGE</option>
                  <option value="RED">RED</option>
                </select>
              </div>
            </div>
            <input name="headline" required className={inputCls} placeholder="Headline" />
            <textarea name="detail" rows={2} className={inputCls} placeholder="Detail (optional)" />
            {advState?.error && <p className="text-sm text-red-600">{advState.error}</p>}
            {advState?.success && <p className="text-sm text-emerald-600">{advState.success}</p>}
            {delState?.error && <p className="text-sm text-red-600">{delState.error}</p>}
            <SubmitButton>Save advisory</SubmitButton>
          </form>
        )}
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-stone-700">
          Country health requirements
        </h2>
        {health.length === 0 && (
          <p className="text-sm text-stone-400">No health reference data yet.</p>
        )}
        {canEdit && (
          <form action={healthAction} className="mt-3 space-y-3 border-t border-stone-100 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="health-country" className={labelCls}>
                  Country (ISO-2)
                </label>
                <input id="health-country" name="country" required className={inputCls} placeholder="NG" />
              </div>
              <div>
                <label htmlFor="health-vax" className={labelCls}>
                  Vaccinations (comma-separated)
                </label>
                <input id="health-vax" name="vaccinations" className={inputCls} placeholder="Yellow fever, Typhoid" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-stone-600">
              <input type="checkbox" name="malariaRisk" defaultChecked className="h-4 w-4" />
              Malaria risk
            </label>
            <textarea name="notes" rows={2} className={inputCls} placeholder="Notes (optional)" />
            {healthState?.error && <p className="text-sm text-red-600">{healthState.error}</p>}
            {healthState?.success && <p className="text-sm text-emerald-600">{healthState.success}</p>}
            <SubmitButton>Save health data</SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}