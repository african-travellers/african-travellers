"use client";

import { useState } from "react";
import type { ComplianceOverview, SpendBucketRow } from "@/lib/services/analytics";
import type { CorridorBenchmark } from "@/lib/services/benchmarks";
import { Card } from "@/components/ui";

type BudgetRow = {
  name: string;
  budget: number | null;
  spend: number;
  utilisation: number | null;
  overBudget: boolean;
};
type BudgetResult = {
  rows: BudgetRow[];
  totalBudget: number;
  totalSpend: number;
};

function fmt(base: string, n: number) {
  return `${base} ${Math.round(n).toLocaleString("en-US")}`;
}

const TABS = ["Compliance", "Spend", "Budgets", "Benchmarks"] as const;

export function AnalyticsClient({
  base,
  compliance,
  spend,
  budgets,
  benchmarks,
}: {
  base: string;
  compliance: ComplianceOverview;
  spend: SpendBucketRow[];
  budgets: BudgetResult;
  benchmarks: CorridorBenchmark[];
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Compliance");
  const best = (arr: number[]) => Math.max(...arr, 1);

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              tab === t
                ? "bg-brand-600 text-white"
                : "border border-stone-300 bg-white text-stone-600 hover:bg-stone-50"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Compliance" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-700">
              Compliance by department
            </h2>
            <ul className="space-y-2.5">
              {compliance.byDepartment.map((d) => (
                <li key={d.name}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium">{d.name}</span>
                    <span className="text-stone-500">
                      {d.compliant}/{d.total} · {d.rate.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${d.rate}%` }}
                    />
                  </div>
                </li>
              ))}
              {compliance.byDepartment.length === 0 && (
                <p className="text-sm text-stone-400">No trips in the window.</p>
              )}
            </ul>
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-700">
              Compliance by traveller
            </h2>
            <ul className="space-y-2.5">
              {compliance.byTraveller.slice(0, 12).map((d) => (
                <li key={d.name}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium">{d.name}</span>
                    <span className="text-stone-500">
                      {d.compliant}/{d.total} · {d.rate.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${d.rate}%` }}
                    />
                  </div>
                </li>
              ))}
              {compliance.byTraveller.length === 0 && (
                <p className="text-sm text-stone-400">No trips in the window.</p>
              )}
            </ul>
          </Card>

          <Card className="lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold text-stone-700">
              Out-of-policy spend by violation type
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {compliance.byFlagKind.map((k) => (
                <div
                  key={k.kind}
                  className="rounded-lg border border-stone-200 p-3"
                >
                  <p className="text-xs text-stone-500">{k.label}</p>
                  <p className="mt-1 text-lg font-semibold">
                    {fmt(base, k.spend)}
                  </p>
                  <p className="text-xs text-stone-400">{k.trips} flagged trip(s)</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold text-stone-700">
              Flagged trips (drilldown)
            </h2>
            {compliance.flaggedTrips.length === 0 ? (
              <p className="text-sm text-stone-400">
                No out-of-policy trips in the last 6 months.
              </p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {compliance.flaggedTrips.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {t.purpose} · {t.destination}
                      </p>
                      <p className="truncate text-xs text-stone-400">
                        {t.requesterName}
                      </p>
                    </div>
                    <span className="text-sm font-semibold">
                      {fmt(base, t.estTotalInBase)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === "Spend" && (
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-stone-700">
            Spend by category · last 6 months
          </h2>
          <div className="space-y-4">
            {spend.map((b) => {
              const max = best(b.trend.map((t) => t.amount));
              return (
                <div key={b.bucket}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium capitalize">{b.bucket}</span>
                    <span className="text-stone-500">{fmt(base, b.total)}</span>
                  </div>
                  <div className="flex h-6 items-end gap-1">
                    {b.trend.map((t) => (
                      <div
                        key={t.month}
                        title={`${t.month}: ${fmt(base, t.amount)}`}
                        className="flex-1 rounded-t bg-brand-500"
                        style={{ height: `${Math.max(4, (t.amount / max) * 100)}%` }}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-stone-400">
                    {b.trend.map((t) => t.month).join(" · ")}
                  </p>
                </div>
              );
            })}
            {spend.length === 0 && (
              <p className="text-sm text-stone-400">No expenses in the window.</p>
            )}
          </div>
        </Card>
      )}

      {tab === "Budgets" && (
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-stone-700">
            Department budget utilisation
          </h2>
          <p className="mb-4 text-xs text-stone-500">
            Actual spend (last 30 days) vs monthly budget, in {base}.
          </p>
          <ul className="space-y-3">
            {budgets.rows.map((r) => {
              const pct = r.utilisation ?? 0;
              const bar = Math.min(100, pct);
              return (
                <li key={r.name}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium">{r.name}</span>
                    <span
                      className={
                        r.overBudget
                          ? "font-semibold text-red-600"
                          : "text-stone-500"
                      }
                    >
                      {r.budget === null
                        ? `${fmt(base, r.spend)} (no budget set)`
                        : `${fmt(base, r.spend)} / ${fmt(base, r.budget)} · ${pct.toFixed(0)}%${r.overBudget ? " 🔺" : ""}`}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className={`h-full rounded-full ${r.overBudget ? "bg-red-500" : "bg-brand-500"}`}
                      style={{ width: `${bar}%` }}
                    />
                  </div>
                </li>
              );
            })}
            {budgets.rows.length === 0 && (
              <p className="text-sm text-stone-400">
                Create departments and set monthly budgets to see utilisation.
              </p>
            )}
          </ul>
        </Card>
      )}

      {tab === "Benchmarks" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {benchmarks.map((c) => (
            <Card key={c.routeKey}>
              <h3 className="mb-1 text-sm font-semibold text-stone-800">
                {c.origin} → {c.destination}
              </h3>
              <p className="mb-3 text-xs text-stone-400">{c.trips} trip(s)</p>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-stone-500">Avg est cost</dt>
                  <dd className="font-medium">
                    {c.avgEstCost === null ? "—" : fmt(base, c.avgEstCost)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Avg duration</dt>
                  <dd className="font-medium">
                    {c.avgDurationDays === null ? "—" : `${c.avgDurationDays} day(s)`}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Median hotel/night</dt>
                  <dd className="font-medium">
                    {c.medianHotelRate === null ? "—" : fmt(base, c.medianHotelRate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Typical lead time</dt>
                  <dd className="font-medium">
                    {c.typicalLeadDays === null ? "—" : `${c.typicalLeadDays} day(s)`}
                  </dd>
                </div>
              </dl>
            </Card>
          ))}
          {benchmarks.length === 0 && (
            <Card className="lg:col-span-2">
              <p className="text-sm text-stone-400">
                Corridor benchmarks appear once trips exist on common routes.
              </p>
            </Card>
          )}
        </div>
      )}
    </>
  );
}