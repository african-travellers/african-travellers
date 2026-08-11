"use client";

import { useActionState } from "react";
import { saveTemplate, removeTemplate } from "@/lib/actions/templates";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls, btnSecondary } from "@/components/ui";
import { COUNTRIES } from "@/lib/countries";
import { CURRENCIES } from "@/lib/fx";

type Template = {
  id: string;
  name: string;
  purpose: string;
  originCity: string;
  originCountry: string;
  destinationCity: string;
  destinationCountry: string;
  destinationTier: number;
  estFlightCost: number;
  estHotelCost: number;
  estGroundCost: number;
  currency: string;
  defaultStartOffsetDays: number;
  defaultDurationDays: number;
  attendanceRoles: string | null;
  creatorName: string;
};

export function TemplatesPanel({
  baseCurrency,
  templates,
}: {
  baseCurrency: string;
  templates: Template[];
}) {
  const [state, action] = useActionState(saveTemplate, undefined);

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4 rounded-lg border border-stone-200 p-4">
        <h3 className="text-sm font-semibold text-stone-800">New template</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="name" className={labelCls}>Template name</label>
            <input id="name" name="name" required placeholder="Monthly Lagos office visit" className={inputCls} />
          </div>
          <div>
            <label htmlFor="attendanceRoles" className={labelCls}>Attendance roles (comma-separated, optional)</label>
            <input id="attendanceRoles" name="attendanceRoles" placeholder="TRAVELLER, APPROVER" className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="purpose" className={labelCls}>Purpose</label>
            <input id="purpose" name="purpose" required placeholder="Client kickoff, quarterly sync" className={inputCls} />
          </div>
          <div>
            <label htmlFor="originCity" className={labelCls}>Origin city</label>
            <input id="originCity" name="originCity" required placeholder="Nairobi" className={inputCls} />
          </div>
          <div>
            <label htmlFor="originCountry" className={labelCls}>Origin country</label>
            <select id="originCountry" name="originCountry" className={inputCls}>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="destinationCity" className={labelCls}>Destination city</label>
            <input id="destinationCity" name="destinationCity" required placeholder="Lagos" className={inputCls} />
          </div>
          <div>
            <label htmlFor="destinationCountry" className={labelCls}>Destination country</label>
            <select id="destinationCountry" name="destinationCountry" className={inputCls}>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="destinationTier" className={labelCls}>Destination tier</label>
            <select id="destinationTier" name="destinationTier" className={inputCls} defaultValue="2">
              <option value={1}>Tier 1 — major hub</option>
              <option value={2}>Tier 2 — secondary city</option>
              <option value={3}>Tier 3 — other</option>
            </select>
          </div>
          <div>
            <label htmlFor="currency" className={labelCls}>Currency</label>
            <select id="currency" name="currency" defaultValue={baseCurrency} className={inputCls}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="defaultStartOffsetDays" className={labelCls}>Start offset (working days)</label>
            <input id="defaultStartOffsetDays" name="defaultStartOffsetDays" type="number" min={0} defaultValue={5} className={inputCls} />
          </div>
          <div>
            <label htmlFor="defaultDurationDays" className={labelCls}>Duration (days)</label>
            <input id="defaultDurationDays" name="defaultDurationDays" type="number" min={1} defaultValue={3} className={inputCls} />
          </div>
          <div>
            <label htmlFor="estFlightCost" className={labelCls}>Est. flight</label>
            <input id="estFlightCost" name="estFlightCost" type="number" min={0} step="any" defaultValue={0} className={inputCls} />
          </div>
          <div>
            <label htmlFor="estHotelCost" className={labelCls}>Est. hotel (total)</label>
            <input id="estHotelCost" name="estHotelCost" type="number" min={0} step="any" defaultValue={0} className={inputCls} />
          </div>
          <div>
            <label htmlFor="estGroundCost" className={labelCls}>Est. ground</label>
            <input id="estGroundCost" name="estGroundCost" type="number" min={0} step="any" defaultValue={0} className={inputCls} />
          </div>
        </div>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        <SubmitButton>Save template</SubmitButton>
      </form>

      {templates.length === 0 ? (
        <p className="px-1 text-sm text-stone-400">
          No templates yet — create one above, then start trip requests from it.
        </p>
      ) : (
        <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
          {templates.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-stone-800">{t.name}</p>
                <p className="text-xs text-stone-500">
                  {t.originCity} → {t.destinationCity} · {t.currency} · {t.estFlightCost + t.estHotelCost + t.estGroundCost} {t.currency} est.
                  {t.attendanceRoles ? ` · roles: ${t.attendanceRoles}` : ""}
                </p>
                <p className="text-xs text-stone-400">
                  {t.purpose} · created by {t.creatorName} · starts {t.defaultStartOffsetDays} workdays out, {t.defaultDurationDays}d
                </p>
              </div>
              <form action={removeTemplate} className="shrink-0">
                <input type="hidden" name="templateId" value={t.id} />
                <button type="submit" className={`${btnSecondary} text-xs !px-3 !py-1.5 text-red-600`}>
                  Delete
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}