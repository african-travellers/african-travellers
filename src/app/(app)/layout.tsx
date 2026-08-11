import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { logout } from "@/lib/actions/auth";
import { AppShell } from "@/components/AppShell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const unread = await db.notification.count({
    where: { userId: user.id, read: false },
  });

  return (
    <AppShell
      user={{
        name: user.name,
        role: user.role,
        orgName: user.org.name,
        orgLogo: user.org.logoPath,
      }}
      unread={unread}
      logoutAction={logout}
    >
      {children}
    </AppShell>
  );
}
