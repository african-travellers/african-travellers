"use client";

import { useActionState } from "react";
import { importTeamMembers } from "@/lib/actions/import";
import { SubmitButton } from "@/components/SubmitButton";
import { labelCls, inputCls } from "@/components/ui";

const COLUMNS =
  "name, email, role, grade, payoutMethod, payoutPhone, department, managerEmail, passportCountry, passportExpiry";

export function ImportMembersForm() {
  const [state, action] = useActionState(importTeamMembers, undefined);

  return (
    <div>
      <h3 className="text-sm font-semibold text-stone-700">Bulk import (CSV)</h3>
      <p className="mt-1 mb-3 text-xs text-stone-500">
        Columns: {COLUMNS}. Rows with errors are skipped and reported below;
        valid rows create members + email invitations.
      </p>
      <form action={action} className="space-y-3">
        <div>
          <label htmlFor="file" className={labelCls}>
            CSV file
          </label>
          <input
            id="file"
            name="file"
            type="file"
            accept=".csv,text/csv"
            required
            className={inputCls}
          />
        </div>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.result && state.result.created > 0 && (
          <p className="text-sm text-emerald-600">
            Imported {state.result.created} members ({state.result.invited}{" "}
            invitations queued).
          </p>
        )}
        {state?.result && state.result.errors.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-xs font-semibold text-amber-800">
              {state.result.errors.length} row(s) need attention:
            </p>
            <ul className="mt-1 list-inside list-disc space-y-1 text-xs text-amber-800">
              {state.result.errors.map((e) => (
                <li key={`${e.row}-${e.email}`}>
                  Row {e.row} ({e.email || "no email"}): {e.error}
                </li>
              ))}
            </ul>
          </div>
        )}
        <SubmitButton>Import members</SubmitButton>
      </form>
    </div>
  );
}