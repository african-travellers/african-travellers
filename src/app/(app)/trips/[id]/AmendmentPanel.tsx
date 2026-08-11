"use client";

import { useActionState } from "react";
import { proposeTripAmendment, decideTripAmendment } from "@/lib/actions/amendments";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

export type AmendmentView = {
  id: string;
  field: string;
  oldValue: string;
  newValue: string;
  reason: string;
  status: string;
  requestedByName: string;
};

export function AmendmentPanel({
  tripId,
  trip,
  amendments,
  canPropose,
  canDecide,
}: {
  tripId: string;
  trip: {
    startDate: string;
    endDate: string;
    destinationCity: string;
    destinationCountry: string;
    estFlightCost: number;
    estHotelCost: number;
    estGroundCost: number;
  };
  amendments: AmendmentView[];
  canPropose: boolean;
  canDecide: boolean;
}) {
  const [state, action] = useActionState(proposeTripAmendment, undefined);

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-stone-700">Amendments</h2>

      {amendments.length > 0 && (
        <ul className="space-y-2">
          {amendments.map((a) => (
            <li key={a.id} className="rounded-lg border border-stone-200 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">
                  {a.field} {a.oldValue && <>· {a.oldValue} → </>}
                  {a.newValue}
                  <span
                    className={`ml-2 rounded px-1.5 py-0.5 text-xs ${
                      a.status === "APPROVED"
                        ? "bg-emerald-100 text-emerald-800"
                        : a.status === "REJECTED"
                          ? "bg-red-100 text-red-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {a.status.toLowerCase()}
                  </span>
                </p>
                {canDecide && a.status === "PENDING" && (
                  <form action={decideTripAmendment} className="flex gap-1">
                    <input type="hidden" name="amendmentId" value={a.id} />
                    <button
                      type="submit"
                      name="decision"
                      value="APPROVED"
                      className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Approve
                    </button>
                    <button
                      type="submit"
                      name="decision"
                      value="REJECTED"
                      className="rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      Reject
                    </button>
                  </form>
                )}
              </div>
              <p className="mt-1 text-xs text-stone-500">
                {a.reason} · by {a.requestedByName}
              </p>
            </li>
          ))}
        </ul>
      )}

      {canPropose && (
        <form action={action} className="space-y-3 border-t border-stone-100 pt-4">
          <input type="hidden" name="tripId" value={tripId} />
          <input
            type="hidden"
            name="oldValue"
            value={`${trip.startDate.slice(0, 10)} — ${trip.endDate.slice(0, 10)} / ${trip.destinationCity}, ${trip.destinationCountry}`}
          />
          <div>
            <label htmlFor="amendment-field" className={labelCls}>
              What to change
            </label>
            <select id="amendment-field" name="field" className={inputCls}>
              <option value="DATES">Dates</option>
              <option value="DESTINATION">Destination</option>
              <option value="COSTS">Estimated costs</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>New start {`(YYYY-MM-DD)`}</label>
              <input name="startDate" type="date" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>New end</label>
              <input name="endDate" type="date" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>New destination city</label>
              <input name="destCity" className={inputCls} placeholder={trip.destinationCity} />
            </div>
            <div>
              <label className={labelCls}>New destination country (ISO-2)</label>
              <input name="destCountry" className={inputCls} placeholder={trip.destinationCountry} />
            </div>
            <div>
              <label className={labelCls}>Flight cost</label>
              <input name="flightCost" type="number" min={0} step="any" className={inputCls} defaultValue={trip.estFlightCost} />
            </div>
            <div>
              <label className={labelCls}>Hotel cost</label>
              <input name="hotelCost" type="number" min={0} step="any" className={inputCls} defaultValue={trip.estHotelCost} />
            </div>
            <div>
              <label className={labelCls}>Ground cost</label>
              <input name="groundCost" type="number" min={0} step="any" className={inputCls} defaultValue={trip.estGroundCost} />
            </div>
            <div>
              <label className={labelCls}>Other / override value</label>
              <input name="newValue" className={inputCls} placeholder="Free-text override" />
            </div>
          </div>
          <div>
            <label htmlFor="amendment-reason" className={labelCls}>
              Reason
            </label>
            <textarea
              id="amendment-reason"
              name="reason"
              required
              rows={2}
              className={inputCls}
              placeholder="Why is this change needed?"
            />
          </div>
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
          {state?.success && (
            <p className="text-sm text-emerald-600">{state.success}</p>
          )}
          <SubmitButton>Propose amendment</SubmitButton>
        </form>
      )}
    </div>
  );
}