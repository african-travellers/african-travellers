"use client";

import { useActionState } from "react";
import {
  deleteGlMapping,
  upsertGlMapping,
} from "@/lib/actions/gl-mappings";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

export const MAPPING_CATEGORIES = [
  "FLIGHT",
  "ACCOMMODATION",
  "GROUND_TRANSPORT",
  "MEALS",
  "VISA_FEES",
  "COMMUNICATION",
  "OTHER",
] as const;

export type MappingView = {
  id: string;
  category: string;
  glAccount: string;
  glDescription?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
};

export function GlMappingPanel({
  mappings,
  departments,
  canEdit,
}: {
  mappings: MappingView[];
  departments: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const [state, action] = useActionState(upsertGlMapping, undefined);
  const [delState, delAction] = useActionState(deleteGlMapping, undefined);
  const used = new Set(mappings.map((m) => `${m.category}|${m.departmentId ?? ""}`));

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-stone-700">
        GL account mapping
      </h2>
      <p className="text-xs text-stone-400">
        Maps each expense category to a GL account for journal exports. Leave
        department blank for a category-wide default; a mapping is required for
        every category you export.
      </p>

      {mappings.length === 0 ? (
        <p className="text-sm text-stone-400">
          No mappings yet — journal exports will reference empty accounts until
          you define them.
        </p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {mappings.map((m) => (
            <li
              key={m.id}
              className="flex items-center justify-between gap-3 py-2 text-sm"
            >
              <div>
                <p className="font-medium">
                  {m.category}
                  {m.departmentName && (
                    <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-500">
                      {m.departmentName}
                    </span>
                  )}
                </p>
                <p className="font-mono text-xs text-stone-500">
                  {m.glAccount}
                  {m.glDescription ? ` — ${m.glDescription}` : ""}
                </p>
              </div>
              {canEdit && (
                <form action={delAction}>
                  <input type="hidden" name="mappingId" value={m.id} />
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
        <form action={action} className="space-y-3 border-t border-stone-100 pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gl-category" className={labelCls}>
                Category
              </label>
              <select
                id="gl-category"
                name="category"
                required
                className={inputCls}
                defaultValue={
                  MAPPING_CATEGORIES.find((c) => !used.has(`${c}|`)) ??
                  MAPPING_CATEGORIES[0]
                }
              >
                {MAPPING_CATEGORIES.map((c) => (
                  <option key={c} value={c} disabled={used.has(`${c}|`)}>
                    {c}
                    {used.has(`${c}|`) ? " (mapped)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="gl-account" className={labelCls}>
                GL account
              </label>
              <input
                id="gl-account"
                name="glAccount"
                required
                className={inputCls}
                placeholder="e.g. 6210"
              />
            </div>
            <div>
              <label htmlFor="gl-dept" className={labelCls}>
                Department (optional override)
              </label>
              <select id="gl-dept" name="departmentId" className={inputCls}>
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="gl-desc" className={labelCls}>
                GL description (optional)
              </label>
              <input
                id="gl-desc"
                name="glDescription"
                className={inputCls}
                placeholder="Travel — flights"
              />
            </div>
          </div>
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
          {state?.success && (
            <p className="text-sm text-emerald-600">{state.success}</p>
          )}
          {delState?.error && <p className="text-sm text-red-600">{delState.error}</p>}
          <SubmitButton>Save mapping</SubmitButton>
        </form>
      )}
    </div>
  );
}