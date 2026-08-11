"use client";

import { useActionState } from "react";
import Link from "next/link";
import { login } from "@/lib/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";
import { LogoMark } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { inputCls, labelCls } from "@/components/ui";

export default function LoginPage() {
  const [state, action] = useActionState(login, undefined);

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-stone-100 px-4">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mb-3 flex justify-center">
            <LogoMark size={72} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-brand-700">
            African Travellers OS
          </h1>
          <p className="mt-2 text-sm text-stone-500">
            The corporate travel operating system for Africa
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-8 shadow-sm">
          <h2 className="mb-6 text-lg font-semibold">Sign in</h2>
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
            <div>
              <label htmlFor="password" className={labelCls}>
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                className={inputCls}
              />
            </div>
            {state?.mfa && (
              <div>
                <label htmlFor="mfaCode" className={labelCls}>
                  Authenticator code
                </label>
                <input
                  id="mfaCode"
                  name="mfaCode"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123 456"
                  autoFocus
                  className={inputCls}
                />
              </div>
            )}
            {state?.error && (
              <p className="text-sm text-red-600">{state.error}</p>
            )}
            <SubmitButton className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
              Sign in
            </SubmitButton>
          </form>
          <p className="mt-4 text-center text-sm">
            <Link href="/forgot-password" className="text-stone-400 hover:text-brand-600">
              Forgot your password?
            </Link>
          </p>
          <p className="mt-2 text-center text-sm text-stone-500">
            New company?{" "}
            <Link href="/signup" className="font-medium text-brand-600 hover:underline">
              Create an organization
            </Link>
          </p>
        </div>
        <p className="mt-6 text-center text-xs text-stone-400">
          Demo: admin@safarico.demo / traveller@safarico.demo / approver@safarico.demo — password{" "}
          <code>demo1234</code>
        </p>
      </div>
    </div>
  );
}
