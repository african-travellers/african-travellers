import Link from "next/link";
import type { Metadata } from "next";
import {
  FileText,
  Plane,
  Receipt,
  ShieldCheck,
  Stamp,
  Wallet,
} from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata: Metadata = {
  title: "African Travellers OS — Corporate travel, built for Africa",
  description:
    "Trip requests, policy-driven approvals, multi-currency expenses, per diems, cash advances and intra-Africa visa guidance — one platform for African business travel.",
};

const FEATURES = [
  {
    icon: Plane,
    title: "Trip requests & approvals",
    body: "Employees request travel in seconds. A configurable policy engine auto-approves compliant trips and routes exceptions through one- or two-stage approval chains with a full audit trail.",
  },
  {
    icon: FileText,
    title: "Travel policy engine",
    body: "Auto-approve thresholds, flight and hotel caps, advance-booking rules, and per diem rates by city tier — enforced automatically on every request, with the exact violations flagged for approvers.",
  },
  {
    icon: Receipt,
    title: "Multi-currency expenses",
    body: "Budget in USD, spend in NGN, report in KES. Every expense converts to your base currency, receipts attach to the trip, and finance exports everything to CSV in one click.",
  },
  {
    icon: Wallet,
    title: "Per diems & cash advances",
    body: "Automatic per diem entitlements by destination tier, plus a cash-advance workflow (request → approve → pay) that matches how African teams actually fund travel — including mobile money payout preferences.",
  },
  {
    icon: Stamp,
    title: "Intra-Africa visa guidance",
    body: "A corridor-based visa guide (visa-free, on-arrival, e-visa, embassy) surfaced automatically on every trip, so nobody discovers a visa problem at the airport.",
  },
  {
    icon: ShieldCheck,
    title: "Duty of care",
    body: "See who is travelling right now, track passport expiries before they bite, and keep an emergency contact on every trip. In-app and email notifications keep everyone informed.",
  },
];

const STEPS = [
  { n: "01", t: "Request", d: "Employee submits destination, dates and estimated costs." },
  { n: "02", t: "Policy check", d: "The engine auto-approves compliant trips instantly." },
  { n: "03", t: "Approve", d: "Exceptions route to approvers — optionally two-stage with finance sign-off." },
  { n: "04", t: "Fund", d: "Per diem entitlement calculated; cash advances requested and paid." },
  { n: "05", t: "Travel", d: "Visa guidance, live travelling-now view, emergency contacts." },
  { n: "06", t: "Reconcile", d: "Receipts captured per trip; finance exports CSV for the ledger." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      {/* Header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <LogoMark size={38} />
          <span className="hidden sm:block">
            <span className="block text-lg leading-tight font-bold tracking-tight text-brand-700">
              African Travellers
            </span>
            <span className="block text-[10px] font-medium tracking-widest text-stone-400 uppercase">
              Corporate Travel OS
            </span>
          </span>
        </div>
        <nav className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:text-brand-700"
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Get started
          </Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pt-12 pb-16 text-center sm:px-6 sm:pt-20 sm:pb-24">
        <div className="mb-6 flex justify-center">
          <LogoMark size={96} />
        </div>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          Corporate travel,{" "}
          <span className="text-brand-600">built for Africa</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base text-stone-500 sm:text-lg">
          Trip requests, policy-driven approvals, multi-currency expenses, per
          diems, cash advances and intra-Africa visa guidance — one platform
          that understands how African businesses actually travel.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/signup"
            className="w-full rounded-lg bg-brand-600 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-700 sm:w-auto"
          >
            Create your workspace — free
          </Link>
          <Link
            href="/login"
            className="w-full rounded-lg border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50 sm:w-auto"
          >
            Try the live demo
          </Link>
        </div>
        <p className="mt-3 text-xs text-stone-400">
          Demo: <code>admin@safarico.demo</code> · password <code>demo1234</code>
        </p>
      </section>

      {/* Why Africa-specific */}
      <section className="border-y border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
            Global tools weren&apos;t built for this
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-sm text-stone-500 sm:text-base">
            54 countries, dozens of currencies, per diem culture, mobile money,
            and visa rules that change by corridor. African Travellers treats
            these as first-class features — not edge cases.
          </p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded-xl border border-stone-200 bg-stone-50 p-6"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <f.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-3 font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-500">
                  {f.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
          From request to reconciliation
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-sm text-stone-500 sm:text-base">
          The complete travel &amp; expense lifecycle, end to end.
        </p>
        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((s) => (
            <li
              key={s.n}
              className="rounded-xl border border-stone-200 bg-white p-5"
            >
              <span className="text-xs font-bold tracking-widest text-brand-600">
                {s.n}
              </span>
              <h3 className="mt-1 font-semibold">{s.t}</h3>
              <p className="mt-1 text-sm text-stone-500">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Platforms */}
      <section className="border-y border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14 text-center sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Web, desktop &amp; API
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-stone-500 sm:text-base">
            A responsive web app for every employee, a native desktop admin
            client for travel managers, and a token-secured REST API —
            multi-tenant and role-based from day one.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-stone-500">
            {["Multi-tenant", "RBAC", "Approval chains", "Audit trail", "CSV export", "Dark mode", "Mobile-first"].map(
              (t) => (
                <span
                  key={t}
                  className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1"
                >
                  {t}
                </span>
              )
            )}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Ready to take control of business travel?
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm text-stone-500 sm:text-base">
          Set up your organization, invite your team, and configure your travel
          policy in under five minutes.
        </p>
        <Link
          href="/signup"
          className="mt-6 inline-block rounded-lg bg-brand-600 px-8 py-3 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Get started free
        </Link>
      </section>

      {/* Footer */}
      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-xs text-stone-400 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <LogoMark size={22} />
            <span>African Travellers OS</span>
          </div>
          <p>© {new Date().getFullYear()} African Travellers. Built for African business.</p>
        </div>
      </footer>
    </div>
  );
}
