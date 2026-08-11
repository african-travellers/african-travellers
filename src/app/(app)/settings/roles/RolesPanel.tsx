"use client";

import { useActionState } from "react";
import { saveRole, destroyRole, setMemberRole } from "@/lib/actions/roles";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls, btnSecondary } from "@/components/ui";

type Role = {
  id: string;
  name: string;
  permissions: string[];
  memberCount: number;
  members: string[];
};

type Member = {
  id: string;
  name: string;
  email: string;
  customRoleId: string | null;
};

const PERMISSIONS = [
  { key: "trips.read", label: "View trips" },
  { key: "trips.create", label: "Create trip requests" },
  { key: "trips.approve", label: "Approve trips" },
  { key: "trips.complete", label: "Complete trips" },
  { key: "expense.manage", label: "Manage own expenses" },
  { key: "expense.report.manage", label: "Manage expense reports" },
  { key: "user.manage", label: "Manage users" },
  { key: "policy.edit", label: "Edit travel policy" },
  { key: "payments.execute", label: "Execute payments" },
  { key: "audit.read", label: "Read audit log" },
  { key: "team.manage", label: "Manage team" },
  { key: "settings.read", label: "Read settings" },
];

export function RolesPanel({ roles, members }: { roles: Role[]; members: Member[] }) {
  const [state, action] = useActionState(saveRole, undefined);

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4 rounded-lg border border-stone-200 p-4">
        <h3 className="text-sm font-semibold text-stone-800">New custom role</h3>
        <div>
          <label htmlFor="name" className={labelCls}>Role name</label>
          <input id="name" name="name" required placeholder="e.g. Regional finance" className={inputCls} />
        </div>
        <div>
          <p className={labelCls}>Permissions granted</p>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {PERMISSIONS.map((p) => (
              <label key={p.key} className="flex items-center gap-2 text-sm text-stone-700">
                <input type="checkbox" name="permission" value={p.key} />
                {p.label}
              </label>
            ))}
          </div>
        </div>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        <SubmitButton>Create role</SubmitButton>
      </form>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-stone-800">Roles</h3>
        {roles.length === 0 ? (
          <p className="text-sm text-stone-400">No custom roles yet.</p>
        ) : (
          <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
            {roles.map((r) => (
              <li key={r.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-stone-800">{r.name}</p>
                    <p className="mt-1 text-xs text-stone-500">
                      {r.permissions.length === 0
                        ? "No extra permissions"
                        : r.permissions.join(", ")}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                      {r.memberCount} member(s)
                      {r.members.length > 0 ? `: ${r.members.join(", ")}` : ""}
                    </p>
                  </div>
                  <form action={destroyRole} className="shrink-0">
                    <input type="hidden" name="roleId" value={r.id} />
                    <button type="submit" className={`${btnSecondary} text-xs !px-3 !py-1.5 text-red-600`}>
                      Delete
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-stone-800">Assign members</h3>
        <div className="space-y-2">
          {members.map((m) => (
            <form key={m.id} action={setMemberRole} className="flex flex-col gap-2 rounded-lg border border-stone-200 p-3 sm:flex-row sm:items-center sm:justify-between">
              <input type="hidden" name="userId" value={m.id} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-stone-800">{m.name}</p>
                <p className="text-xs text-stone-400">{m.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <select name="customRoleId" defaultValue={m.customRoleId ?? ""} className={`${inputCls} w-48`}>
                  <option value="">— base role only —</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
                <SubmitButton className={`${btnSecondary} text-xs`}>Assign</SubmitButton>
              </div>
            </form>
          ))}
        </div>
      </div>
    </div>
  );
}