"use client";

import { useActionState } from "react";
import { addDepartment, deleteDepartment } from "@/lib/actions/departments";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

export type DepartmentView = {
  id: string;
  name: string;
  glCode?: string | null;
  monthlyBudget?: number | null;
  memberCount: number;
};

export function DepartmentsPanel({
  departments,
  baseCurrency,
  canEdit,
}: {
  departments: DepartmentView[];
  baseCurrency: string;
  canEdit: boolean;
}) {
  const [state, action] = useActionState(addDepartment, undefined);

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-stone-700">
        Departments &amp; cost centers
      </h2>
      {departments.length === 0 ? (
        <p className="text-sm text-stone-400">
          No departments yet — spend is unattributed until you add them.
        </p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {departments.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div>
                <p className="font-medium">
                  {d.name}
                  {d.glCode && (
                    <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs text-stone-500">
                      GL {d.glCode}
                    </span>
                  )}
                </p>
                <p className="text-xs text-stone-400">
                  {d.memberCount} member{d.memberCount === 1 ? "" : "s"}
                  {d.monthlyBudget
                    ? ` · budget ${baseCurrency} ${d.monthlyBudget.toLocaleString()}/mo`
                    : ""}
                </p>
              </div>
              {canEdit && d.memberCount === 0 && (
                <form action={deleteDepartment}>
                  <input type="hidden" name="departmentId" value={d.id} />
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="dept-name" className={labelCls}>
                Name
              </label>
              <input id="dept-name" name="name" required className={inputCls} placeholder="Sales" />
            </div>
            <div>
              <label htmlFor="dept-gl" className={labelCls}>
                GL code (optional)
              </label>
              <input id="dept-gl" name="glCode" className={inputCls} placeholder="6100" />
            </div>
            <div>
              <label htmlFor="dept-budget" className={labelCls}>
                Monthly budget ({baseCurrency})
              </label>
              <input
                id="dept-budget"
                name="monthlyBudget"
                type="number"
                min={0}
                className={inputCls}
                placeholder="0 = none"
              />
            </div>
          </div>
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
          {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}
          <SubmitButton>Add department</SubmitButton>
        </form>
      )}
    </div>
  );
}
