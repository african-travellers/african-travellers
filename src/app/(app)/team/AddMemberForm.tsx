"use client";

import { useActionState } from "react";
import { addTeamMember } from "@/lib/actions/team";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

const ROLES = ["TRAVELLER", "APPROVER", "TRAVEL_MANAGER", "ADMIN"];
const PAYOUTS = ["BANK_TRANSFER", "MPESA", "MTN_MOMO", "AIRTEL_MONEY"];

const PASSPORT_COUNTRIES = [
  ["KE", "Kenya"], ["NG", "Nigeria"], ["ZA", "South Africa"], ["GH", "Ghana"],
  ["EG", "Egypt"], ["ET", "Ethiopia"], ["RW", "Rwanda"], ["TZ", "Tanzania"],
  ["UG", "Uganda"], ["SN", "Senegal"], ["CI", "Cote d'Ivoire"], ["MA", "Morocco"],
  ["US", "United States"], ["GB", "United Kingdom"], ["AE", "UAE"], ["CN", "China"],
] as const;

export function AddMemberForm({
  departments = [],
  managers = [],
}: {
  departments?: { id: string; name: string }[];
  managers?: { id: string; name: string }[];
}) {
  const [state, action] = useActionState(addTeamMember, undefined);

  return (
    <form action={action} className="space-y-3">
      <div>
        <label htmlFor="name" className={labelCls}>
          Full name
        </label>
        <input id="name" name="name" required className={inputCls} />
      </div>
      <div>
        <label htmlFor="email" className={labelCls}>
          Email
        </label>
        <input id="email" name="email" type="email" required className={inputCls} />
      </div>
      <div>
        <label htmlFor="role" className={labelCls}>
          Role
        </label>
        <select id="role" name="role" className={inputCls}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="grade" className={labelCls}>
          Grade (optional)
        </label>
        <input id="grade" name="grade" className={inputCls} placeholder="e.g. Senior Analyst" />
      </div>
      <div>
        <label htmlFor="payoutMethod" className={labelCls}>
          Reimbursement payout
        </label>
        <select id="payoutMethod" name="payoutMethod" className={inputCls}>
          {PAYOUTS.map((p) => (
            <option key={p} value={p}>
              {p.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="payoutPhone" className={labelCls}>
          Mobile money number (optional)
        </label>
        <input id="payoutPhone" name="payoutPhone" className={inputCls} placeholder="+254 7…" />
      </div>
      <div>
        <label htmlFor="departmentId" className={labelCls}>
          Department (optional)
        </label>
        <select id="departmentId" name="departmentId" className={inputCls}>
          <option value="">— none —</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="managerId" className={labelCls}>
          Line manager (optional)
        </label>
        <select id="managerId" name="managerId" className={inputCls}>
          <option value="">— none —</option>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="passportCountry" className={labelCls}>
          Passport nationality (for visa checks)
        </label>
        <select id="passportCountry" name="passportCountry" className={inputCls}>
          <option value="">— not set —</option>
          {PASSPORT_COUNTRIES.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="passportExpiry" className={labelCls}>
          Passport expiry (optional)
        </label>
        <input id="passportExpiry" name="passportExpiry" type="date" className={inputCls} />
      </div>
      <div>
        <label htmlFor="password" className={labelCls}>
          Temporary password (optional)
        </label>
        <input
          id="password"
          name="password"
          type="password"
          minLength={8}
          className={inputCls}
          placeholder="Leave blank to email an invitation link"
        />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}
      <SubmitButton>Add member</SubmitButton>
    </form>
  );
}
