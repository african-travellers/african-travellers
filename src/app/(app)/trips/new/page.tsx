import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { prefilledRequest } from "@/lib/services/templates";
import { corridorBenchmarks } from "@/lib/services/benchmarks";
import { PageHeader, Card } from "@/components/ui";
import { NewTripForm } from "./NewTripForm";
import { TemplatePicker } from "./TemplatePicker";

export default async function NewTripPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;

  const [policy, members, templates, benchmarks] = await Promise.all([
    db.travelPolicy.findUnique({
      where: { orgId: user.orgId },
    }),
    db.user.findMany({
      where: { orgId: user.orgId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.tripTemplate.findMany({
      where: { orgId: user.orgId },
      orderBy: { name: "asc" },
    }),
    corridorBenchmarks(user.orgId),
  ]);

  const template = params.template
    ? templates.find((t) => t.id === params.template) ?? null
    : null;

  let prefill: React.ComponentProps<typeof NewTripForm>["template"] = null;
  if (template) {
    const pre = prefilledRequest(template);
    prefill = {
      id: template.id,
      name: template.name,
      purpose: template.purpose,
      originCity: template.originCity,
      originCountry: template.originCountry,
      destinationCity: template.destinationCity,
      destinationCountry: template.destinationCountry,
      destinationTier: template.destinationTier,
      estFlightCost: template.estFlightCost,
      estHotelCost: template.estHotelCost,
      estGroundCost: template.estGroundCost,
      currency: template.currency,
      startDate: pre.startDate,
      endDate: pre.endDate,
    };
  }

  return (
    <>
      <PageHeader
        title="New trip request"
        subtitle={`Policy: auto-approved under ${policy?.autoApproveThreshold} ${user.org.baseCurrency} with no violations`}
      />
      <Card className="max-w-2xl">
        <TemplatePicker templates={templates} current={template?.id ?? null} />
        <NewTripForm
          baseCurrency={user.org.baseCurrency}
          members={members}
          template={prefill}
          benchmarks={benchmarks}
        />
      </Card>
    </>
  );
}