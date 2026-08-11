"use client";

import { useActionState } from "react";
import { updatePolicy } from "@/lib/actions/policy";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

type Props = {
  canEdit: boolean;
  baseCurrency: string;
  policy: {
    autoApproveThreshold: number;
    maxFlightCost: number;
    maxHotelPerNight: number;
    minAdvanceDays: number;
    approvalLevels: number;
    taxFromReference: boolean;
    taxRecorded: boolean;
    checkInIntervalDays: number;
    checkInGraceHours: number;
    requireInsurance: boolean;
    blockHighRiskDestinations: boolean;
    managerApprovalRequired: boolean;
  };
  rates: { tier1: number; tier2: number; tier3: number };
  orgLogo?: string | null;
};

export function PolicyForm({ canEdit, baseCurrency, policy, rates, orgLogo }: Props) {
  const [state, action] = useActionState(updatePolicy, undefined);

  return (
    <form action={action} className="space-y-5">
      <fieldset disabled={!canEdit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="autoApproveThreshold" className={labelCls}>
              Auto-approve threshold ({baseCurrency})
            </label>
            <input
              id="autoApproveThreshold"
              name="autoApproveThreshold"
              type="number"
              min={0}
              defaultValue={policy.autoApproveThreshold}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="maxFlightCost" className={labelCls}>
              Max flight cost ({baseCurrency})
            </label>
            <input
              id="maxFlightCost"
              name="maxFlightCost"
              type="number"
              min={0}
              defaultValue={policy.maxFlightCost}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="maxHotelPerNight" className={labelCls}>
              Max hotel / night ({baseCurrency})
            </label>
            <input
              id="maxHotelPerNight"
              name="maxHotelPerNight"
              type="number"
              min={0}
              defaultValue={policy.maxHotelPerNight}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="minAdvanceDays" className={labelCls}>
              Min advance booking (days)
            </label>
            <input
              id="minAdvanceDays"
              name="minAdvanceDays"
              type="number"
              min={0}
              defaultValue={policy.minAdvanceDays}
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="approvalLevels" className={labelCls}>
              Approval chain
            </label>
            <select
              id="approvalLevels"
              name="approvalLevels"
              defaultValue={policy.approvalLevels}
              className={inputCls}
            >
              <option value={1}>1 level — any approver decides</option>
              <option value={2}>
                2 levels — approver first, then admin/finance sign-off
              </option>
            </select>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-stone-700">
            Per diem daily rates ({baseCurrency})
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="tier1" className={labelCls}>
                Tier 1 (major hubs)
              </label>
              <input
                id="tier1"
                name="tier1"
                type="number"
                min={0}
                defaultValue={rates.tier1}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="tier2" className={labelCls}>
                Tier 2
              </label>
              <input
                id="tier2"
                name="tier2"
                type="number"
                min={0}
                defaultValue={rates.tier2}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="tier3" className={labelCls}>
                Tier 3
              </label>
              <input
                id="tier3"
                name="tier3"
                type="number"
                min={0}
                defaultValue={rates.tier3}
                className={inputCls}
              />
            </div>
          </div>
        </div>
        <fieldset>
          <p className="mb-2 text-sm font-semibold text-stone-700">Tax defaults</p>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-stone-600">
            <input
              type="checkbox"
              name="taxFromReference"
              defaultChecked={policy.taxFromReference}
              className="h-4 w-4"
            />
            Prefill tax fields from the destination country&apos;s VAT rules
          </label>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-stone-600">
            <input
              type="checkbox"
              name="taxRecorded"
              defaultChecked={policy.taxRecorded}
              className="h-4 w-4"
            />
            Record tax as a separate journal line in exports (else net amount only)
          </label>
        </fieldset>
        <fieldset>
          <p className="mb-2 text-sm font-semibold text-stone-700">Duty of care</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="checkInIntervalDays" className={labelCls}>
                Check-in interval (days)
              </label>
              <input
                id="checkInIntervalDays"
                name="checkInIntervalDays"
                type="number"
                min={1}
                defaultValue={policy.checkInIntervalDays}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="checkInGraceHours" className={labelCls}>
                Missed check-in grace (hours)
              </label>
              <input
                id="checkInGraceHours"
                name="checkInGraceHours"
                type="number"
                min={1}
                defaultValue={policy.checkInGraceHours}
                className={inputCls}
              />
            </div>
          </div>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-stone-600">
            <input
              type="checkbox"
              name="requireInsurance"
              defaultChecked={policy.requireInsurance}
              className="h-4 w-4"
            />
            Require travel insurance reference before departure
          </label>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-stone-600">
            <input
              type="checkbox"
              name="blockHighRiskDestinations"
              defaultChecked={policy.blockHighRiskDestinations}
              className="h-4 w-4"
            />
            Block auto-approval for ORANGE/RED advisory destinations
          </label>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-stone-600">
            <input
              type="checkbox"
              name="managerApprovalRequired"
              defaultChecked={policy.managerApprovalRequired}
              className="h-4 w-4"
            />
            Manager-first approval — the traveller&apos;s line manager must approve before
            organisation approvers (falls back to the approver set when no manager is on file)
          </label>
        </fieldset>
        <div>
          <label htmlFor="logo" className={labelCls}>
            Organization logo (PNG/JPEG/SVG, max 5 MB)
          </label>
          {orgLogo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={orgLogo} alt="Current logo" className="mb-2 h-12 w-12 rounded-lg border border-stone-200 object-contain" />
          )}
          <input
            id="logo"
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className={`${inputCls} file:mr-3 file:rounded file:border-0 file:bg-brand-50 file:px-2 file:py-1 file:text-xs file:font-medium file:text-brand-700`}
          />
        </div>
      </fieldset>

      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}
      {canEdit ? (
        <SubmitButton>Save policy</SubmitButton>
      ) : (
        <p className="text-sm text-stone-400">
          Only admins and travel managers can edit the policy.
        </p>
      )}
    </form>
  );
}
