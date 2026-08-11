"use client";

import { useActionState } from "react";
import { resetPassword } from "@/lib/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPassword, undefined);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div>
        <label htmlFor="password" className={labelCls}>
          New password (min 8 characters)
        </label>
        <input
          id="password"
          name="password"
          type="password"
          minLength={8}
          required
          autoFocus
          className={inputCls}
        />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <SubmitButton className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
        Set password &amp; sign in
      </SubmitButton>
    </form>
  );
}
