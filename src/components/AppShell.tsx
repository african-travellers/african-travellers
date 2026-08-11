"use client";

// Responsive app chrome: fixed sidebar on desktop, top bar + slide-over
// drawer on mobile. Mobile-first; the drawer closes on navigation.
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BarChart3,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  Menu,
  Plane,
  Receipt,
  ScrollText,
  ShieldCheck,
  Stamp,
  Users,
  X,
  FileSpreadsheet,
  HeartPulse,
  Wallet,
  Repeat,
  UserCog,
} from "lucide-react";
import { LogoMark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/trips", label: "Trips", icon: Plane },
  { href: "/approvals", label: "Approvals", icon: ClipboardCheck },
  { href: "/expenses", label: "Expenses", icon: Receipt },
  { href: "/expense-reports", label: "Expense reports", icon: FileSpreadsheet },
  { href: "/payments", label: "Payments", icon: Wallet, adminOnly: true },
  { href: "/analytics", label: "Analytics", icon: BarChart3, adminOnly: true },
  { href: "/duty-of-care", label: "Duty of care", icon: HeartPulse },
  { href: "/visa-guide", label: "Visa Guide", icon: Stamp },
  { href: "/team", label: "Team", icon: Users },
  { href: "/settings/templates", label: "Templates", icon: Repeat, adminOnly: true },
  { href: "/settings/roles", label: "Roles", icon: UserCog, adminOnly: true },
  { href: "/policy", label: "Policy", icon: FileText },
  { href: "/audit", label: "Audit", icon: ScrollText, adminOnly: true },
  { href: "/security", label: "Security", icon: ShieldCheck },
];

type ShellUser = {
  name: string;
  role: string;
  orgName: string;
  orgLogo?: string | null;
};

export function AppShell({
  user,
  unread,
  logoutAction,
  children,
}: {
  user: ShellUser;
  unread: number;
  logoutAction: () => Promise<void>;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const brand = (
    <Link
      href="/dashboard"
      className="flex items-center gap-2.5"
      onClick={() => setOpen(false)}
    >
      {user.orgLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={user.orgLogo} alt="" className="h-9 w-9 rounded-lg object-contain" />
      ) : (
        <LogoMark size={34} />
      )}
      <span>
        <span className="block text-base leading-tight font-bold tracking-tight text-brand-700">
          African Travellers
        </span>
        <span className="block text-[10px] font-medium tracking-widest text-stone-400 uppercase">
          Corporate Travel OS
        </span>
      </span>
    </Link>
  );

  const nav = (
    <nav className="flex-1 space-y-0.5 p-3">
      {NAV.filter(
        (item) => !item.adminOnly || ["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
      ).map((item) => {
        const active = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
              active
                ? "bg-brand-50 text-brand-700"
                : "text-stone-600 hover:bg-brand-50 hover:text-brand-700"
            }`}
          >
            <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
      <Link
        href="/notifications"
        onClick={() => setOpen(false)}
        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
          pathname.startsWith("/notifications")
            ? "bg-brand-50 text-brand-700"
            : "text-stone-600 hover:bg-brand-50 hover:text-brand-700"
        }`}
      >
        <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
        Notifications
        {unread > 0 && (
          <span className="ml-auto rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
    </nav>
  );

  const footer = (
    <div className="border-t border-stone-200 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-stone-500">
            {user.orgName} · {user.role.replaceAll("_", " ")}
          </p>
        </div>
        <ThemeToggle />
      </div>
      <form action={logoutAction}>
        <button
          type="submit"
          className="text-xs font-medium text-stone-400 hover:text-red-600"
        >
          Sign out
        </button>
      </form>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 z-30 hidden w-60 flex-col border-r border-stone-200 bg-white lg:flex">
        <div className="border-b border-stone-200 px-5 py-4">{brand}</div>
        {nav}
        {footer}
      </aside>

      {/* Mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-stone-200 bg-white px-4 lg:hidden">
        {brand}
        <div className="flex items-center gap-2">
          <Link
            href="/notifications"
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-500"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unread > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-4 rounded-full bg-brand-600 px-1 text-center text-[10px] leading-4 font-semibold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-600"
          >
            {open ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-stone-200 bg-white lg:hidden">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
              {brand}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </>
      )}

      <main className="mt-14 flex-1 px-4 py-6 sm:px-6 lg:mt-0 lg:ml-60 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
