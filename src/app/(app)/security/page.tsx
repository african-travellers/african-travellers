import { requireUser } from "@/lib/session";
import { otpauthUri } from "@/lib/services/totp";
import { Card, PageHeader } from "@/components/ui";
import { MfaPanel } from "./MfaPanel";

export default async function SecurityPage() {
  const user = await requireUser();

  return (
    <>
      <PageHeader
        title="Security"
        subtitle="Protect your account with two-factor authentication."
      />
      <Card className="max-w-xl">
        <MfaPanel
          enabled={!!user.mfaSecret}
          email={user.email}
          uriPrefix={otpauthUri("SECRET", user.email).replace("SECRET", "")}
        />
      </Card>
    </>
  );
}
