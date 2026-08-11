"use client";

import { useActionState } from "react";
import { addAttendee } from "@/lib/actions/attendees";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

export type AttendeeView = {
  id: string;
  userId: string;
  name: string;
  role: string;
  departmentName?: string | null;
  allocatedFlight: number;
  allocatedHotel: number;
  allocatedGround: number;
};

export function AttendeesPanel({
  tripId,
  attendees,
  members,
  currency,
  canEdit,
  flightTotal,
  hotelTotal,
  groundTotal,
}: {
  tripId: string;
  attendees: AttendeeView[];
  members: { id: string; name: string }[];
  currency: string;
  canEdit: boolean;
  flightTotal: number;
  hotelTotal: number;
  groundTotal: number;
}) {
  const [state, action] = useActionState(addAttendee, undefined);
  const present = new Set(
    attendees.map((a) => `${a.userId}|${a.role}`)
  );

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-stone-700">
        Travellers ({attendees.length})
      </h2>

      {attendees.length === 0 ? (
        <p className="text-sm text-stone-400">No attendees yet.</p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {attendees.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div>
                <p className="font-medium">
                  {a.name}
                  {a.role === "REQUESTER" && (
                    <span className="ml-2 rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">
                      requester
                    </span>
                  )}
                  {a.departmentName && (
                    <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-500">
                      {a.departmentName}
                    </span>
                  )}
                </p>
                <p className="text-xs text-stone-400">
                  Flight {a.allocatedFlight.toLocaleString()} · Hotel{" "}
                  {a.allocatedHotel.toLocaleString()} · Ground{" "}
                  {a.allocatedGround.toLocaleString()} {currency}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-stone-400">
        Allocations (in {currency}): flight {flightTotal.toLocaleString()} /{" "}
        {flightTotal.toLocaleString()} · hotel {hotelTotal.toLocaleString()} ·
        ground {groundTotal.toLocaleString()} — the requester takes the unallocated
        remainder of each bucket.
      </p>

      {canEdit && (
        <form action={action} className="space-y-3 border-t border-stone-100 pt-4">
          <input type="hidden" name="tripId" value={tripId} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label htmlFor="attendee-user" className={labelCls}>
                Add traveller
              </label>
              <select id="attendee-user" name="userId" className={inputCls}>
                {members.map((m) => (
                  <option key={m.id} value={m.id} disabled={present.has(`${m.id}|ATTENDEE`) || present.has(`${m.id}|REQUESTER`)}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="allocFlight" className={labelCls}>
                Flight ({currency})
              </label>
              <input
                id="allocFlight"
                name="allocatedFlight"
                type="number"
                min={0}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="allocHotel" className={labelCls}>
                Hotel ({currency})
              </label>
              <input
                id="allocHotel"
                name="allocatedHotel"
                type="number"
                min={0}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="allocGround" className={labelCls}>
                Ground ({currency})
              </label>
              <input
                id="allocGround"
                name="allocatedGround"
                type="number"
                min={0}
                className={inputCls}
              />
            </div>
          </div>
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
          {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}
          <SubmitButton>Add traveller</SubmitButton>
        </form>
      )}
    </div>
  );
}