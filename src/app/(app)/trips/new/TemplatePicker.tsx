"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { labelCls, inputCls } from "@/components/ui";

type Template = {
  id: string;
  name: string;
  originCity: string;
  originCountry: string;
  destinationCity: string;
  destinationCountry: string;
};

export function TemplatePicker({
  templates,
  current,
}: {
  templates: Template[];
  current: string | null;
}) {
  const pathname = usePathname();

  if (templates.length === 0) return null;

  return (
    <div className="mb-4 border-b border-stone-100 pb-4">
      <label htmlFor="templatePick" className={labelCls}>
        Start from a template
      </label>
      <select
        id="templatePick"
        className={inputCls}
        value={current ?? ""}
        onChange={(e) => {
          const v = e.target.value;
          window.location.href = v ? `${pathname}?template=${v}` : pathname;
        }}
      >
        <option value="">Blank request</option>
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name} — {t.originCity} → {t.destinationCity}
          </option>
        ))}
      </select>
      {current && (
        <Link href="/trips/new" className="text-xs font-medium text-brand-600 hover:underline">
          Clear template prefill
        </Link>
      )}
    </div>
  );
}