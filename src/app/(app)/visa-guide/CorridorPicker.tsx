"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { COUNTRIES } from "@/lib/countries";
import { inputCls, labelCls } from "@/components/ui";

export function CorridorPicker({ from, to }: { from?: string; to?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function update(key: "from" | "to", value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.replace(`/visa-guide?${params.toString()}`);
  }

  return (
    <div className="grid max-w-lg grid-cols-2 gap-4">
      <div>
        <label htmlFor="from" className={labelCls}>
          Passport country
        </label>
        <select
          id="from"
          value={from ?? ""}
          onChange={(e) => update("from", e.target.value)}
          className={inputCls}
        >
          <option value="">Select…</option>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="to" className={labelCls}>
          Destination
        </label>
        <select
          id="to"
          value={to ?? ""}
          onChange={(e) => update("to", e.target.value)}
          className={inputCls}
        >
          <option value="">Select…</option>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
