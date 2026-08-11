import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { PageHeader, Card } from "@/components/ui";
import { PolicyForm } from "./PolicyForm";
import { DepartmentsPanel } from "./DepartmentsPanel";
import { GlMappingPanel } from "./GlMappingPanel";
import { ReferenceDataPanel } from "./ReferenceDataPanel";
import { PolicyAskBox } from "@/components/PolicyAskBox";
import { hotelCapReviewCandidates } from "@/lib/services/benchmarks";
import { money } from "@/lib/format";

export default async function PolicyPage() {
  const user = await requireUser();
  const canEdit = ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);

  const [policy, rates, departments, mappings, advisories, health] = await Promise.all([
    db.travelPolicy.findUnique({ where: { orgId: user.orgId } }),
    db.perDiemRate.findMany({
      where: { orgId: user.orgId },
      orderBy: { tier: "asc" },
    }),
    db.department.findMany({
      where: { orgId: user.orgId },
      orderBy: { name: "asc" },
      include: { _count: { select: { users: true } } },
    }),
    db.glMapping.findMany({
      where: { orgId: user.orgId },
      include: { department: true },
      orderBy: { category: "asc" },
    }),
    db.travelAdvisory.findMany({ orderBy: { country: "asc" } }),
    db.countryHealthRequirement.findMany({ orderBy: { country: "asc" } }),
  ]);

  if (!policy) {
    return (
      <PageHeader title="Travel policy" subtitle="No policy configured for this organization." />
    );
  }

  const rateFor = (tier: number) => rates.find((r) => r.tier === tier)?.dailyRate ?? 0;

  const capReview = await hotelCapReviewCandidates(
    user.orgId,
    policy.maxHotelPerNight
  );

  return (
    <>
      <PageHeader
        title="Travel policy"
        subtitle={`All amounts in ${user.org.baseCurrency}. Requests within limits are auto-approved.`}
      />
      {capReview.length > 0 && (
        <Card className="mb-4 border-amber-200 bg-amber-50 max-w-2xl">
          <h2 className="mb-1 text-sm font-semibold text-amber-800">
            Hotel cap review suggested
          </h2>
          <p className="mb-2 text-sm text-amber-700">
            Median hotel rates on these corridors run above the{" "}
            {money(policy.maxHotelPerNight, user.org.baseCurrency)}/night cap:
          </p>
          <ul className="space-y-1 text-sm text-amber-800">
            {capReview.map((c) => (
              <li key={c.routeKey}>
                {c.origin} → {c.destination}: median{" "}
                {money(c.medianHotelRate!, user.org.baseCurrency)}/night
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="max-w-2xl">
        <h2 className="mb-2 text-sm font-semibold text-stone-700">
          Ask the policy assistant
        </h2>
        <PolicyAskBox />
      </Card>
      <Card className="mt-4 max-w-2xl">
        <PolicyForm
          canEdit={canEdit}
          baseCurrency={user.org.baseCurrency}
          policy={{
            autoApproveThreshold: policy.autoApproveThreshold,
            maxFlightCost: policy.maxFlightCost,
            maxHotelPerNight: policy.maxHotelPerNight,
            minAdvanceDays: policy.minAdvanceDays,
            approvalLevels: policy.approvalLevels,
            taxFromReference: policy.taxFromReference,
            taxRecorded: policy.taxRecorded,
            checkInIntervalDays: policy.checkInIntervalDays,
            checkInGraceHours: policy.checkInGraceHours,
            requireInsurance: policy.requireInsurance,
            blockHighRiskDestinations: policy.blockHighRiskDestinations,
            managerApprovalRequired: policy.managerApprovalRequired,
          }}
          rates={{ tier1: rateFor(1), tier2: rateFor(2), tier3: rateFor(3) }}
          orgLogo={user.org.logoPath}
        />
      </Card>
      <Card className="mt-4 max-w-2xl">
        <DepartmentsPanel
          departments={departments.map((d) => ({
            id: d.id,
            name: d.name,
            glCode: d.glCode,
            monthlyBudget: d.monthlyBudget,
            memberCount: d._count.users,
          }))}
          baseCurrency={user.org.baseCurrency}
          canEdit={canEdit}
        />
      </Card>
      <Card className="mt-4 max-w-2xl">
        <GlMappingPanel
          mappings={mappings.map((m) => ({
            id: m.id,
            category: m.category,
            glAccount: m.glAccount,
            glDescription: m.glDescription,
            departmentId: m.departmentId,
            departmentName: m.department?.name ?? null,
          }))}
          departments={departments.map((d) => ({ id: d.id, name: d.name }))}
          canEdit={canEdit}
        />
      </Card>
      <Card className="mt-4 max-w-2xl">
        <ReferenceDataPanel
          advisories={advisories.map((a) => ({
            country: a.country,
            level: a.level,
            headline: a.headline,
            detail: a.detail,
          }))}
          health={health.map((h) => ({
            country: h.country,
            vaccinations: h.vaccinations,
            malariaRisk: h.malariaRisk,
            notes: h.notes,
          }))}
          canEdit={canEdit}
        />
      </Card>
    </>
  );
}
