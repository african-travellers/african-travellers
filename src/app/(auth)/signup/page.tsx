"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signup } from "@/lib/actions/auth";
import { SubmitButton } from "@/components/SubmitButton";
import { LogoMark } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { inputCls, labelCls } from "@/components/ui";
import { COUNTRIES } from "@/lib/countries";
import { CURRENCIES } from "@/lib/fx";

export default function SignupPage() {
  const [state, action] = useActionState(signup, undefined);

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-stone-100 px-4 py-10">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <div className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <div className="mb-3 flex justify-center">
            <LogoMark size={72} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-brand-700">
            African Travellers OS
          </h1>
          <p className="mt-2 text-sm text-stone-500">
            Set up your company&apos;s travel workspace
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-8 shadow-sm">
          <form action={action} className="space-y-4">
            <div>
              <label htmlFor="orgName" className={labelCls}>
                Company name
              </label>
              <input
                id="orgName"
                name="orgName"
                required
                className={inputCls}
                placeholder="Safari Logistics Ltd"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="country" className={labelCls}>
                  HQ country
                </label>
                <select id="country" name="country" required className={inputCls}>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="baseCurrency" className={labelCls}>
                  Base currency
                </label>
                <select
                  id="baseCurrency"
                  name="baseCurrency"
                  required
                  className={inputCls}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <hr className="border-stone-200" />
            <div>
              <label htmlFor="name" className={labelCls}>
                Your name
              </label>
              <input id="name" name="name" required className={inputCls} />
            </div>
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
              />
            </div>
            <div>
              <label htmlFor="password" className={labelCls}>
                Password (min 8 characters)
              </label>
              <input
                id="password"
                name="password"
                type="password"
                minLength={8}
                required
                className={inputCls}
              />
            </div>
            {state?.error && (
              <p className="text-sm text-red-600">{state.error}</p>
            )}
            <SubmitButton className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
              Create workspace
            </SubmitButton>
          </form>
          <p className="mt-6 text-center text-sm text-stone-500">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-brand-600 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
