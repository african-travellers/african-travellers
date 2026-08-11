import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { PageHeader, Card } from "@/components/ui";
import { TemplatesPanel } from "./TemplatesPanel";

export default async function TemplatesPage() {
  const user = await requireUser();
  if (!["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) redirect("/dashboard");
  const templates = await db.tripTemplate.findMany({
    where: { orgId: user.orgId },
    include: { creator: { select: { name: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <>
      <PageHeader
        title="Trip templates"
        subtitle="Reusable trip blueprints — start a new request pre-filled from a template. Recurrence is a phase-2 addition."
      />
      <Card className="mt-4 max-w-4xl">
        <TemplatesPanel
          baseCurrency={user.org.baseCurrency}
          templates={templates.map((t) => ({
            id: t.id,
            name: t.name,
            purpose: t.purpose,
            originCity: t.originCity,
            originCountry: t.originCountry,
            destinationCity: t.destinationCity,
            destinationCountry: t.destinationCountry,
            destinationTier: t.destinationTier,
            estFlightCost: t.estFlightCost,
            estHotelCost: t.estHotelCost,
            estGroundCost: t.estGroundCost,
            currency: t.currency,
            defaultStartOffsetDays: t.defaultStartOffsetDays,
            defaultDurationDays: t.defaultDurationDays,
            attendanceRoles: t.attendanceRoles,
            creatorName: t.creator.name,
          }))}
        />
      </Card>
    </>
  );
}