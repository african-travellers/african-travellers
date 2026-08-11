"use client";

import { useState } from "react";
import { useActionState } from "react";
import { Hotel, Plane } from "lucide-react";
import { book, cancelTripBooking } from "@/lib/actions/booking";
import { money } from "@/lib/format";
import { SubmitButton } from "@/components/SubmitButton";

export type OfferView = {
  reference: string;
  kind: "FLIGHT" | "HOTEL";
  summary: string;
  detail: string;
  amount: number;
  currency: string;
  tags: string[];
};

export type BookingView = {
  id: string;
  kind: string;
  summary: string;
  amount: number;
  currency: string;
  status: string;
};

export function BookingSection({
  tripId,
  offers,
  bookings,
  canBook,
}: {
  tripId: string;
  offers: OfferView[];
  bookings: BookingView[];
  canBook: boolean;
}) {
  const [state, action] = useActionState(book, undefined);
  const [tab, setTab] = useState<"FLIGHT" | "HOTEL">("FLIGHT");

  const active = bookings.filter((b) => b.status === "BOOKED");
  const bookedKinds = new Set(active.map((b) => b.kind));
  const shown = offers.filter((o) => o.kind === tab);

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-stone-700">
        Bookings
        <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-500">
          demo inventory
        </span>
      </h2>

      {active.length > 0 && (
        <ul className="space-y-2">
          {active.map((b) => (
            <li
              key={b.id}
              className="flex items-start justify-between gap-3 rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-sm"
            >
              <div>
                <p className="flex items-start gap-1.5 font-medium text-emerald-800">
                  {b.kind === "FLIGHT" ? (
                    <Plane className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Hotel className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{b.summary}</span>
                </p>
                <p className="mt-0.5 text-xs text-emerald-700">
                  {money(b.amount, b.currency)} · confirmed
                </p>
              </div>
              {canBook && (
                <form action={cancelTripBooking}>
                  <input type="hidden" name="bookingId" value={b.id} />
                  <input type="hidden" name="tripId" value={tripId} />
                  <button
                    type="submit"
                    className="text-xs font-medium text-stone-400 hover:text-red-600"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {canBook && offers.length > 0 && (
        <>
          <div className="flex gap-1 rounded-lg bg-stone-100 p-1 text-sm font-medium">
            {(["FLIGHT", "HOTEL"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`flex-1 rounded-md px-3 py-1.5 ${
                  tab === k
                    ? "bg-white text-brand-700 shadow-sm"
                    : "text-stone-500 hover:text-stone-700"
                }`}
              >
                {k === "FLIGHT" ? "Flights" : "Hotels"}
              </button>
            ))}
          </div>

          {bookedKinds.has(tab) ? (
            <p className="text-xs text-stone-400">
              A {tab.toLowerCase()} is already booked — cancel it to rebook.
            </p>
          ) : (
            <ul className="space-y-2">
              {shown.map((o) => (
                <li
                  key={o.reference}
                  className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 p-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{o.summary}</p>
                    <p className="text-xs text-stone-500">
                      {o.detail}
                      {o.tags.map((t) => (
                        <span
                          key={t}
                          className="ml-1.5 rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-medium text-brand-700"
                        >
                          {t}
                        </span>
                      ))}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold whitespace-nowrap">
                      {money(o.amount, o.currency)}
                    </p>
                    <form action={action}>
                      <input type="hidden" name="tripId" value={tripId} />
                      <input type="hidden" name="reference" value={o.reference} />
                      <SubmitButton className="mt-1 rounded bg-brand-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50">
                        Book
                      </SubmitButton>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <p className="text-xs text-stone-400">
        Demo inventory — live Duffel/Amadeus search plugs in behind the same
        interface.
      </p>
    </div>
  );
}
