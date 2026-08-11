"use client";

import { useActionState, useMemo, useState } from "react";
import { createTrip } from "@/lib/actions/trips";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";
import { COUNTRIES } from "@/lib/countries";
import { CURRENCIES } from "@/lib/fx";

export function NewTripForm({
  baseCurrency,
  members,
  template,
  benchmarks = [],
}: {
  baseCurrency: string;
  members: { id: string; name: string }[];
  template: {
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
    startDate: Date;
    endDate: Date;
  } | null;
  benchmarks?: {
    routeKey: string;
    origin: string;
    destination: string;
    trips: number;
    avgEstCost: number | null;
    medianHotelRate: number | null;
  }[];
}) {
  const [state, action] = useActionState(createTrip, undefined);
  const [attendees, setAttendees] = useState<{ userId: string }[]>([]);
  const [origin, setOrigin] = useState(template?.originCity ?? "");
  const [destination, setDestination] = useState(
    template?.destinationCity ?? ""
  );
  const iso = (d?: Date) => (d ? d.toISOString().slice(0, 10) : "");

  const routeKey = `${origin.trim().toLowerCase()} → ${destination.trim().toLowerCase()}`;
  const benchmark = useMemo(
    () => benchmarks.find((b) => b.routeKey === routeKey) ?? null,
    [benchmarks, routeKey]
  );

  const addAttendee = () => {
    const available = members.filter(
      (m) => !attendees.some((a) => a.userId === m.id)
    );
    if (available.length === 0) return;
    setAttendees((prev) => [...prev, { userId: available[0].id }]);
  };

  const removeAttendee = (i: number) =>
    setAttendees((prev) => prev.filter((_, idx) => idx !== i));

  const setAttendeeUser = (i: number, userId: string) =>
    setAttendees((prev) => prev.map((a, idx) => (idx === i ? { userId } : a)));

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="purpose" className={labelCls}>
          Purpose of travel
        </label>
        <input
          id="purpose"
          name="purpose"
          required
          defaultValue={template?.purpose ?? ""}
          className={inputCls}
          placeholder="Client kickoff meeting, Lagos office"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="originCity" className={labelCls}>
            Origin city
          </label>
          <input id="originCity" name="originCity" required defaultValue={template?.originCity ?? ""} onChange={(e) => setOrigin(e.target.value)} className={inputCls} placeholder="Nairobi" />
        </div>
        <div>
          <label htmlFor="originCountry" className={labelCls}>
            Origin country
          </label>
          <select id="originCountry" name="originCountry" defaultValue={template?.originCountry ?? "KE"} className={inputCls}>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="destinationCity" className={labelCls}>
            Destination city
          </label>
          <input id="destinationCity" name="destinationCity" required defaultValue={template?.destinationCity ?? ""} onChange={(e) => setDestination(e.target.value)} className={inputCls} placeholder="Lagos" />
        </div>
        <div>
          <label htmlFor="destinationCountry" className={labelCls}>
            Destination country
          </label>
          <select id="destinationCountry" name="destinationCountry" defaultValue={template?.destinationCountry ?? "NG"} className={inputCls}>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {benchmark && (
        <div className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-sm text-brand-800">
          Similar trips on this route averaged{" "}
          <span className="font-semibold">
            {baseCurrency} {Math.round(benchmark.avgEstCost ?? 0)}
          </span>{" "}
          estimated cost over {benchmark.trips} trip(s)
          {benchmark.medianHotelRate
            ? ` — median hotel ${baseCurrency} ${benchmark.medianHotelRate}/night`
            : ""}
          .
        </div>
      )}

      <div>
        <label htmlFor="destinationTier" className={labelCls}>
          Destination city tier (for per diem)
        </label>
        <select id="destinationTier" name="destinationTier" className={inputCls} defaultValue={template?.destinationTier ?? 2}>
          <option value={1}>Tier 1 — major hub (Lagos, Nairobi, Joburg, Cairo…)</option>
          <option value={2}>Tier 2 — secondary city</option>
          <option value={3}>Tier 3 — other</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="startDate" className={labelCls}>
            Start date
          </label>
          <input id="startDate" name="startDate" type="date" required defaultValue={iso(template?.startDate)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="endDate" className={labelCls}>
            End date
          </label>
          <input id="endDate" name="endDate" type="date" required defaultValue={iso(template?.endDate)} className={inputCls} />
        </div>
      </div>

      <div>
        <label htmlFor="currency" className={labelCls}>
          Cost currency
        </label>
        <select id="currency" name="currency" defaultValue={template?.currency ?? baseCurrency} className={inputCls}>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="emergencyContact" className={labelCls}>
          Emergency contact (name &amp; phone, optional)
        </label>
        <input
          id="emergencyContact"
          name="emergencyContact"
          className={inputCls}
          placeholder="Jane Doe +254 700 000000"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="estFlightCost" className={labelCls}>
            Est. flight
          </label>
          <input id="estFlightCost" name="estFlightCost" type="number" min={0} step="any" defaultValue={template?.estFlightCost ?? 0} className={inputCls} />
        </div>
        <div>
          <label htmlFor="estHotelCost" className={labelCls}>
            Est. hotel (total)
          </label>
          <input id="estHotelCost" name="estHotelCost" type="number" min={0} step="any" defaultValue={template?.estHotelCost ?? 0} className={inputCls} />
        </div>
        <div>
          <label htmlFor="estGroundCost" className={labelCls}>
            Est. ground
          </label>
          <input id="estGroundCost" name="estGroundCost" type="number" min={0} step="any" defaultValue={template?.estGroundCost ?? 0} className={inputCls} />
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold text-stone-700">
          Additional travellers (optional)
        </p>
        <p className="text-xs text-stone-400">
          Split estimated costs across attendees. The requester automatically
          takes the unallocated remainder of each bucket — allocations must
          reconcile to the totals above.
        </p>

        {attendees.map((a, i) => (
          <div
            key={i}
            className="mt-3 rounded-lg border border-stone-200 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  name="attendeeUserId"
                  value={a.userId}
                  onChange={(e) => setAttendeeUser(i, e.target.value)}
                  className={inputCls}
                >
                  {members
                    .filter(
                      (m) =>
                        m.id === a.userId ||
                        !attendees.some((x) => x.userId === m.id)
                    )
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    name="attendeeFlight"
                    type="number"
                    min={0}
                    step="any"
                    defaultValue={0}
                    placeholder="Flight"
                    className={inputCls}
                  />
                  <input
                    name="attendeeHotel"
                    type="number"
                    min={0}
                    step="any"
                    defaultValue={0}
                    placeholder="Hotel"
                    className={inputCls}
                  />
                  <input
                    name="attendeeGround"
                    type="number"
                    min={0}
                    step="any"
                    defaultValue={0}
                    placeholder="Ground"
                    className={inputCls}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeAttendee(i)}
                className="text-xs font-medium text-stone-400 hover:text-red-600"
              >
                Remove
              </button>
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={addAttendee}
          className="mt-3 text-sm font-medium text-brand-600 hover:underline"
        >
          + Add traveller
        </button>
      </div>

      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}

      <SubmitButton>Submit trip request</SubmitButton>
    </form>
  );
}
