import Link from "next/link";
import { AlertTriangle, Check, Plane, Wallet, X } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { markAllNotificationsRead } from "@/lib/actions/notifications";
import { Card, PageHeader, EmptyState, btnSecondary } from "@/components/ui";

const TYPE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  TRIP_SUBMITTED: Plane,
  TRIP_APPROVED: Check,
  TRIP_REJECTED: X,
  ADVANCE_REQUESTED: Wallet,
  ADVANCE_APPROVED: Wallet,
  ADVANCE_REJECTED: Wallet,
  DOCUMENT_EXPIRY: AlertTriangle,
};

function timeAgo(d: Date) {
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default async function NotificationsPage() {
  const user = await requireUser();
  const notifications = await db.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={unread > 0 ? `${unread} unread` : "You're all caught up"}
        action={
          unread > 0 ? (
            <form action={markAllNotificationsRead}>
              <button type="submit" className={btnSecondary}>
                Mark all as read
              </button>
            </form>
          ) : undefined
        }
      />

      {notifications.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          hint="Trip submissions, approvals and document warnings show up here."
        />
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-stone-100">
            {notifications.map((n) => {
              const inner = (
                <div className="flex items-start gap-3 px-5 py-3.5">
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${
                      n.type === "TRIP_REJECTED"
                        ? "bg-red-100 text-red-700"
                        : n.type === "TRIP_APPROVED"
                          ? "bg-emerald-100 text-emerald-700"
                          : n.type === "DOCUMENT_EXPIRY"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-brand-50 text-brand-700"
                    }`}
                  >
                    {(() => {
                      const Icon = TYPE_ICONS[n.type] ?? Plane;
                      return <Icon className="h-3.5 w-3.5" aria-hidden="true" />;
                    })()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm ${n.read ? "text-stone-500" : "font-medium text-stone-800"}`}
                    >
                      {n.message}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-400">
                      {timeAgo(n.createdAt)}
                    </p>
                  </div>
                  {!n.read && (
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                  )}
                </div>
              );
              return (
                <li key={n.id} className={n.read ? "" : "bg-brand-50/40"}>
                  {n.tripId ? (
                    <Link href={`/trips/${n.tripId}`} className="block hover:bg-stone-50">
                      {inner}
                    </Link>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
