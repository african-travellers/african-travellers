"use client";

import { useActionState } from "react";
import Link from "next/link";
import { requestPasswordReset } from "@/lib/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";
import { LogoMark } from "@/components/Logo";
import { inputCls, labelCls } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(requestPasswordReset, undefined);

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-stone-100 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mb-3 flex justify-center">
            <LogoMark size={64} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-700">
            Reset your password
          </h1>
          <p className="mt-2 text-sm text-stone-500">
            We&apos;ll email you a link to set a new one.
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-8 shadow-sm">
          <form action={action} className="space-y-4">
            <div>
              <label htmlFor="email" className={labelCls}>
                Work email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                className={inputCls}
                placeholder="you@company.com"
              />
            </div>
            {state?.success && (
              <p className="text-sm text-emerald-600">{state.success}</p>
            )}
            <SubmitButton className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
              Send reset link
            </SubmitButton>
          </form>
          <p className="mt-6 text-center text-sm text-stone-500">
            <Link href="/login" className="font-medium text-brand-600 hover:underline">
              Back to sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
