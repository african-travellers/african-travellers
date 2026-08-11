"use client";

import { useActionState, useState } from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import {
  beginMfaEnrolment,
  confirmMfa,
  disableMfa,
  type FormState,
} from "@/lib/actions/security";
import { SubmitButton } from "@/components/SubmitButton";
import { btnPrimary, inputCls, labelCls } from "@/components/ui";

export function MfaPanel({
  enabled,
  email,
}: {
  enabled: boolean;
  email: string;
  uriPrefix?: string;
}) {
  const [pending, setPending] = useState<string | null>(null);
  const [confirmState, confirmAction] = useActionState<FormState, FormData>(
    confirmMfa,
    undefined
  );
  const [disableState, disableAction] = useActionState<FormState, FormData>(
    disableMfa,
    undefined
  );

  const secret = confirmState?.pendingSecret ?? pending;
  const nowEnabled = enabled || !!confirmState?.success;

  if (nowEnabled && !disableState?.success) {
    return (
      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-medium text-emerald-600">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Two-factor authentication is on
        </p>
        <p className="text-sm text-stone-500">
          You&apos;ll be asked for a 6-digit code from your authenticator app at
          every sign-in.
        </p>
        <form action={disableAction} className="space-y-3">
          <div>
            <label htmlFor="disable-code" className={labelCls}>
              Current code (to turn off)
            </label>
            <input
              id="disable-code"
              name="code"
              inputMode="numeric"
              placeholder="123 456"
              className={inputCls}
            />
          </div>
          {disableState?.error && (
            <p className="text-sm text-red-600">{disableState.error}</p>
          )}
          <SubmitButton className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-red-600 hover:bg-stone-50">
            Turn off MFA
          </SubmitButton>
        </form>
      </div>
    );
  }

  if (!secret) {
    return (
      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-medium text-stone-600">
          <ShieldOff className="h-4 w-4" aria-hidden="true" />
          Two-factor authentication is off
        </p>
        <p className="text-sm text-stone-500">
          Add a 6-digit authenticator code (Google Authenticator, Authy,
          1Password…) as a second step at sign-in.
        </p>
        <button
          type="button"
          className={btnPrimary}
          onClick={async () => {
            const res = await beginMfaEnrolment();
            if (res?.pendingSecret) setPending(res.pendingSecret);
          }}
        >
          Set up MFA
        </button>
      </div>
    );
  }

  const otpauth = `otpauth://totp/African%20Travellers:${encodeURIComponent(email)}?secret=${secret}&issuer=African%20Travellers`;

  return (
    <form action={confirmAction} className="space-y-4">
      <input type="hidden" name="secret" value={secret} />
      <p className="text-sm font-medium text-stone-700">
        1. Add this key to your authenticator app
      </p>
      <p className="rounded-lg bg-stone-100 px-3 py-2 font-mono text-sm break-all">
        {secret}
      </p>
      <p className="text-xs text-stone-400">
        Or open this link on a device with an authenticator installed:{" "}
        <a href={otpauth} className="text-brand-600 underline">
          add to authenticator
        </a>
      </p>
      <div>
        <label htmlFor="code" className={labelCls}>
          2. Enter the 6-digit code it shows
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          placeholder="123 456"
          required
          className={inputCls}
        />
      </div>
      {confirmState?.error && (
        <p className="text-sm text-red-600">{confirmState.error}</p>
      )}
      <SubmitButton>Verify &amp; enable</SubmitButton>
    </form>
  );
}
