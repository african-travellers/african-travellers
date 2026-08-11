import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { convert } from "@/lib/fx";
import { money, dateRange, dateShort } from "@/lib/format";
import { countryName } from "@/lib/countries";
import { tripNights } from "@/lib/policy";
import { decideTrip, completeTrip } from "@/lib/actions/trips";
import {
  Card,
  PageHeader,
  StatusBadge,
  btnPrimary,
  btnSecondary,
  inputCls,
} from "@/components/ui";
import { AddExpenseForm } from "./AddExpenseForm";
import { AdvanceSection } from "./AdvanceSection";
import { BookingSection } from "./BookingSection";
import { AttendeesPanel } from "./AttendeesPanel";
import { SafetyPanel } from "./SafetyPanel";
import { AmendmentPanel } from "./AmendmentPanel";
import { searchFlightsLive, searchHotels } from "@/lib/services/booking";
import { computeSettlement, computePerAttendeeSettlement } from "@/lib/services/reconciliation";
import { reconcile } from "@/lib/actions/booking";
import { acknowledgeAdvisory } from "@/lib/actions/duty-of-care";
import { InsuranceForm } from "./InsuranceForm";
import { corridorCompatibility } from "@/lib/services/documents";
import { visaTripWarnings } from "@/lib/services/visa-applications";
import { resolveApprovalPath, chainLabels, resolveManagerChain } from "@/lib/services/routing";

export default async function TripDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const base = user.org.baseCurrency;

  const trip = await db.trip.findFirst({
    where: { id, orgId: user.orgId },
    include: {
      requester: true,
      approvals: { include: { approver: true }, orderBy: { createdAt: "desc" } },
      expenses: { orderBy: { createdAt: "desc" } },
      advances: { include: { payouts: { orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" } },
      bookings: { orderBy: { createdAt: "desc" } },
      attendees: { include: { user: true, department: true } },
      checkIns: { orderBy: { dueAt: "asc" } },
      sosAlerts: { where: { status: "OPEN" }, select: { id: true } },
      amendments: {
        include: { requestedBy: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!trip) notFound();

  // Visa rules follow the traveller's passport nationality, not the origin city.
  const passportCountry = trip.requester.passportCountry ?? trip.originCountry;
  const [visa, perDiemRate, policy, advisory, health] = await Promise.all([
    db.visaRequirement.findUnique({
      where: {
        fromCountry_toCountry: {
          fromCountry: passportCountry,
          toCountry: trip.destinationCountry,
        },
      },
    }),
    db.perDiemRate.findUnique({
      where: { orgId_tier: { orgId: user.orgId, tier: trip.destinationTier } },
    }),
    db.travelPolicy.findUnique({ where: { orgId: user.orgId } }),
    db.travelAdvisory.findUnique({ where: { country: trip.destinationCountry } }),
    db.countryHealthRequirement.findUnique({
      where: { country: trip.destinationCountry },
    }),
  ]);
  const approvalLevels = Math.max(1, Math.min(policy?.approvalLevels ?? 1, 2));

  const offers =
    trip.status === "APPROVED"
      ? [
          ...(await searchFlightsLive(trip)),
          ...searchHotels(
            trip,
            tripNights(trip.startDate, trip.endDate),
            policy?.maxHotelPerNight ?? Number.MAX_SAFE_INTEGER
          ),
        ]
      : [];
  const nights = tripNights(trip.startDate, trip.endDate);
  const perDiemEntitlement = (perDiemRate?.dailyRate ?? 0) * nights;

  const settlement = computeSettlement(base, trip.expenses, trip.advances);
  const perAttendee = computePerAttendeeSettlement(
    base,
    trip.attendees.map((a) => ({ id: a.id, userId: a.userId, name: a.user.name })),
    trip.requesterId,
    trip.expenses,
    trip.advances,
    perDiemEntitlement
  );
  const expenseReport = await db.expenseReport.findUnique({ where: { tripId: trip.id } });
  const compat = await corridorCompatibility(
    user.orgId,
    trip.requesterId,
    passportCountry,
    trip.endDate
  );
  const visaWarnings = await visaTripWarnings(user.orgId, trip);
  const canReconcile =
    trip.status === "COMPLETED" &&
    !trip.reconciledAt &&
    ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);

  const approvalPath =
    trip.status === "PENDING_APPROVAL"
      ? await resolveApprovalPath({
          orgId: user.orgId,
          requesterId: trip.requesterId,
          policy,
        })
      : [];
  const managerChain = await resolveManagerChain(user.orgId, trip.requesterId);

  const estTotal = trip.estFlightCost + trip.estHotelCost + trip.estGroundCost;
  const actualTotal = trip.expenses.reduce(
    (sum, e) => sum + convert(e.amount, e.currency, base),
    0
  );
  const orgMembers = await db.user.findMany({
    where: { orgId: user.orgId, isActive: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const canManageAttendees =
    (trip.requesterId === user.id ||
      ["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) &&
    (trip.status === "PENDING_APPROVAL" || trip.status === "APPROVED");

  const canDecide =
    trip.status === "PENDING_APPROVAL" &&
    ["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role);
  const canComplete =
    trip.status === "APPROVED" &&
    (trip.requesterId === user.id ||
      ["ADMIN", "TRAVEL_MANAGER"].includes(user.role));
  const isAttendee = trip.attendees.some((a) => a.userId === user.id);
  const canLogExpense =
    trip.requesterId === user.id ||
    isAttendee ||
    ["ADMIN", "TRAVEL_MANAGER"].includes(user.role);
  const flags = trip.policyFlags ? trip.policyFlags.split("\n") : [];
  const hasFlightBooking =
    trip.status === "APPROVED" &&
    trip.bookings.some((b) => b.kind === "FLIGHT" && b.status === "BOOKED");

  return (
    <>
      <PageHeader
        title={`${trip.originCity} → ${trip.destinationCity}`}
        subtitle={`${countryName(trip.originCountry)} → ${countryName(trip.destinationCountry)} · ${dateRange(trip.startDate, trip.endDate)}`}
        action={
          <div className="flex items-center gap-3">
            {hasFlightBooking && (
              <Link
                href={`/trips/${trip.id}/itinerary`}
                className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Add to Wallet
              </Link>
            )}
            <a
              href={`/exports/trip/${trip.id}`}
              className="text-sm font-medium text-brand-600 hover:underline"
            >
              Add to calendar
            </a>
            <StatusBadge status={trip.status} />
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-700">Trip details</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <dt className="text-stone-500">Traveller</dt>
                <dd className="font-medium">{trip.requester.name}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Purpose</dt>
                <dd className="font-medium">{trip.purpose}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Duration</dt>
                <dd className="font-medium">{nights} night(s)</dd>
              </div>
              <div>
                <dt className="text-stone-500">Requested</dt>
                <dd className="font-medium">{dateShort(trip.createdAt)}</dd>
              </div>
              {trip.emergencyContact && (
                <div>
                  <dt className="text-stone-500">Emergency contact</dt>
                  <dd className="font-medium">{trip.emergencyContact}</dd>
                </div>
              )}
            </dl>
            {trip.autoApproved && (
              <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                ✓ Auto-approved by policy — within threshold, no violations.
              </p>
            )}
            {flags.length > 0 && (
              <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2">
                <p className="text-sm font-medium text-amber-800">Policy flags</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-amber-700">
                  {flags.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
            {trip.checkIns.length > 0 && (
              <div className="mt-4 rounded-lg bg-stone-50 px-3 py-2">
                <p className="text-sm font-medium text-stone-700">
                  Check-in timeline
                </p>
                <ul className="mt-1 space-y-1">
                  {trip.checkIns.map((c) => (
                    <li key={c.id} className="flex items-center justify-between text-xs text-stone-600">
                      <span>
                        {c.scheduleKey}
                        <span className="text-stone-400">
                          {" "}
                          · {dateShort(c.dueAt)}
                        </span>
                      </span>
                      {c.respondedAt ? (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-medium ${
                            c.response === "OK"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {c.response === "OK" ? "safe" : c.response ?? "—"}
                        </span>
                      ) : (
                        <span className="rounded-full bg-stone-200 px-1.5 py-0.5 text-stone-500">
                          pending
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-700">
              Cost summary ({base})
            </h2>
            <dl className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <dt className="text-stone-500">Estimated</dt>
                <dd className="text-lg font-semibold">
                  {money(convert(estTotal, trip.currency, base), base)}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">Actual (logged)</dt>
                <dd className="text-lg font-semibold">{money(actualTotal, base)}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Per diem entitlement</dt>
                <dd className="text-lg font-semibold">
                  {money(perDiemEntitlement, base)}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-stone-400">
              Per diem: {nights} night(s) × Tier {trip.destinationTier} rate (
              {money(perDiemRate?.dailyRate ?? 0, base)}/day)
            </p>
          </Card>

          <Card>
            <AttendeesPanel
              tripId={trip.id}
              attendees={trip.attendees.map((a) => ({
                id: a.id,
                userId: a.userId,
                name: a.user.name,
                role: a.role,
                departmentName: a.department?.name,
                allocatedFlight: a.allocatedFlight ?? 0,
                allocatedHotel: a.allocatedHotel ?? 0,
                allocatedGround: a.allocatedGround ?? 0,
              }))}
              members={orgMembers}
              currency={trip.currency}
              canEdit={canManageAttendees}
              flightTotal={trip.estFlightCost}
              hotelTotal={trip.estHotelCost}
              groundTotal={trip.estGroundCost}
            />
          </Card>

          <Card>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-stone-700">Expense report</h2>
              {expenseReport ? <StatusBadge status={expenseReport.status} /> : null}
            </div>
            {expenseReport ? (
              <>
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-stone-500">Spend</dt>
                    <dd className="text-lg font-semibold">
                      {money(expenseReport.totalAmount, expenseReport.currency || base)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-stone-500">
                      {expenseReport.balance >= 0 ? "Owed to traveller" : "Employee owes"}
                    </dt>
                    <dd
                      className={`text-lg font-semibold ${expenseReport.balance >= 0 ? "text-emerald-600" : "text-red-600"}`}
                    >
                      {money(Math.abs(expenseReport.balance), expenseReport.currency || base)}
                    </dd>
                  </div>
                </dl>
                <Link
                  href={`/expense-reports/${expenseReport.id}`}
                  className="mt-4 inline-block text-sm font-medium text-brand-600 hover:underline"
                >
                  Open report →
                </Link>
              </>
            ) : (
              <p className="text-sm text-stone-400">
                Expenses can be bundled into a report, approved and reimbursed.
              </p>
            )}
          </Card>

          {(trip.status === "APPROVED" || trip.bookings.length > 0) && (
            <Card>
              <BookingSection
                tripId={trip.id}
                offers={offers}
                bookings={trip.bookings.map((b) => ({
                  id: b.id,
                  kind: b.kind,
                  summary: b.summary,
                  amount: b.amount,
                  currency: b.currency,
                  status: b.status,
                }))}
                canBook={
                  trip.status === "APPROVED" &&
                  (trip.requesterId === user.id ||
                    ["ADMIN", "TRAVEL_MANAGER"].includes(user.role))
                }
              />
            </Card>
          )}

          {trip.status === "COMPLETED" && (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-stone-700">
                Settlement
                {trip.reconciledAt ? (
                  <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                    reconciled {dateShort(trip.reconciledAt)}
                  </span>
                ) : (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                    awaiting reconciliation
                  </span>
                )}
              </h2>
              <dl className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <dt className="text-stone-500">Actual spend</dt>
                  <dd className="text-lg font-semibold">
                    {money(settlement.actualSpend, base)}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Advances paid</dt>
                  <dd className="text-lg font-semibold">
                    {money(settlement.advancesPaid, base)}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">
                    {settlement.balance >= 0 ? "Reimburse employee" : "Employee owes"}
                  </dt>
                  <dd
                    className={`text-lg font-semibold ${settlement.balance >= 0 ? "text-emerald-600" : "text-red-600"}`}
                  >
                    {money(Math.abs(settlement.balance), base)}
                  </dd>
                </div>
              </dl>
              {perAttendee.length > 1 && (
                <table className="mt-4 w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-wide text-stone-400">
                      <th className="py-1.5 pr-2 font-medium">Traveller</th>
                      <th className="py-1.5 pr-2 font-medium">Spend</th>
                      <th className="py-1.5 pr-2 font-medium">Advances</th>
                      <th className="py-1.5 pr-2 font-medium">Per diem</th>
                      <th className="py-1.5 font-medium">Settlement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perAttendee.map((r) => (
                      <tr key={r.attendeeId} className="border-b border-stone-100">
                        <td className="py-2 pr-2 font-medium">{r.name}</td>
                        <td className="py-2 pr-2">{money(r.spend, base)}</td>
                        <td className="py-2 pr-2">{money(r.advances, base)}</td>
                        <td className="py-2 pr-2">{money(r.perDiem, base)}</td>
                        <td
                          className={`py-2 ${r.balance >= 0 ? "text-emerald-600" : "text-red-600"}`}
                        >
                          {r.balance >= 0 ? "owe " : "owes "}
                          {money(Math.abs(r.balance), base)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {canReconcile && (
                <form action={reconcile} className="mt-4">
                  <input type="hidden" name="tripId" value={trip.id} />
                  <button type="submit" className={`${btnPrimary} w-full sm:w-auto`}>
                    Mark as reconciled
                  </button>
                </form>
              )}
            </Card>
          )}

          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-700">Expenses</h2>
            {trip.expenses.length === 0 ? (
              <p className="text-sm text-stone-400">No expenses logged yet.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {trip.expenses.map((e) => (
                  <li key={e.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-medium">{e.category.replaceAll("_", " ")}</p>
                      {e.note && <p className="text-xs text-stone-500">{e.note}</p>}
                      {e.receiptPath && (
                        <a
                          href={e.receiptPath}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-brand-600 hover:underline"
                        >
                          View receipt
                        </a>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="font-medium">{money(e.amount, e.currency)}</p>
                      {e.currency !== base && (
                        <p className="text-xs text-stone-400">
                          ≈ {money(convert(e.amount, e.currency, base), base)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {canLogExpense &&
              (trip.status === "APPROVED" || trip.status === "COMPLETED") && (
                <div className="mt-4 border-t border-stone-100 pt-4">
                  <AddExpenseForm
                    tripId={trip.id}
                    defaultCurrency={trip.currency}
                    attendees={trip.attendees.map((a) => ({
                      id: a.id,
                      name: a.user.name,
                      self: a.userId === user.id,
                    }))}
                  />
                </div>
              )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-700">
              Visa requirement
            </h2>
            {passportCountry === trip.destinationCountry ? (
              <p className="text-sm text-stone-500">Domestic trip — no visa needed.</p>
            ) : visa ? (
              <>
                <StatusBadge status={visa.rule} />
                {visa.maxStayDays && (
                  <p className="mt-2 text-sm text-stone-600">
                    Max stay: {visa.maxStayDays} days
                  </p>
                )}
                {visa.notes && (
                  <p className="mt-2 text-sm text-stone-500">{visa.notes}</p>
                )}
              </>
            ) : (
              <p className="text-sm text-stone-400">
                No corridor data — check the embassy for{" "}
                {countryName(trip.destinationCountry)}.
              </p>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-700">
              Documents &amp; compliance
            </h2>
            {compat.warnings.length > 0 ? (
              <ul className="space-y-2">
                {compat.warnings.map((w) => (
                  <li key={w} className="rounded bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {w}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-emerald-700">
                ✓ Passport on file with 6 months&apos; validity past return date.
              </p>
            )}
            {compat.validVisaDocs.length > 0 && (
              <p className="mt-2 text-xs text-stone-500">
                {compat.validVisaDocs.length} valid visa record(s) found for this
                corridor covering the trip dates.
              </p>
            )}
            {visaWarnings.length > 0 && (
              <ul className="mt-3 space-y-2 border-t border-stone-100 pt-3">
                {visaWarnings.map((w) => (
                  <li key={w} className="rounded bg-red-50 px-3 py-2 text-xs text-red-800">
                    {w}
                  </li>
                ))}
              </ul>
            )}
            <a
              href="/visa-guide"
              className="mt-3 inline-block text-xs font-medium text-brand-600 hover:underline"
            >
              Manage documents &amp; applications →
            </a>
          </Card>

          {canDecide && (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-stone-700">
                Decision
                {approvalLevels > 1 && (
                  <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                    stage {trip.approvalStage} of {approvalLevels}
                  </span>
                )}
              </h2>
              <form action={decideTrip} className="space-y-3">
                <input type="hidden" name="tripId" value={trip.id} />
                <textarea
                  name="comment"
                  rows={2}
                  placeholder="Optional comment"
                  className={inputCls}
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    name="decision"
                    value="APPROVED"
                    className={`${btnPrimary} flex-1 !bg-emerald-600 hover:!bg-emerald-700`}
                  >
                    Approve
                  </button>
                  <button
                    type="submit"
                    name="decision"
                    value="REJECTED"
                    className={`${btnSecondary} flex-1 !text-red-600`}
                  >
                    Reject
                  </button>
                </div>
              </form>
            </Card>
          )}

          {canComplete && (
            <Card>
              <form action={completeTrip}>
                <input type="hidden" name="tripId" value={trip.id} />
                <button type="submit" className={`${btnSecondary} w-full`}>
                  Mark trip as completed
                </button>
              </form>
            </Card>
          )}

          {approvalPath.length > 0 && (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-stone-700">
                Approval path
                {policy?.managerApprovalRequired && (
                  <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                    manager-first
                  </span>
                )}
              </h2>
              <ol className="space-y-2">
                {approvalPath.map((step, i) => (
                  <li key={step.role + i} className="text-sm">
                    <span className="font-medium text-stone-500">
                      Step {i + 1} · {step.role.replaceAll("_", " ")}
                    </span>
                    <p className="text-stone-600">{step.label}</p>
                  </li>
                ))}
              </ol>
              {managerChain.length > 1 && (
                <details className="mt-3 text-xs text-stone-400">
                  <summary>Manager chain</summary>
                  <ul className="mt-1 list-disc pl-4">
                    {chainLabels(managerChain).map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </details>
              )}
            </Card>
          )}

          {(trip.status === "APPROVED" ||
            trip.status === "COMPLETED" ||
            trip.advances.length > 0) && (
            <Card>
              <SafetyPanel
                tripId={trip.id}
                canCheckIn={trip.status === "APPROVED"}
                hasOpenSos={trip.sosAlerts.length > 0}
              />
            </Card>
          )}

          {trip.status === "APPROVED" && (
            <Card>
              <AmendmentPanel
                tripId={trip.id}
                trip={{
                  startDate: trip.startDate.toISOString(),
                  endDate: trip.endDate.toISOString(),
                  destinationCity: trip.destinationCity,
                  destinationCountry: trip.destinationCountry,
                  estFlightCost: trip.estFlightCost,
                  estHotelCost: trip.estHotelCost,
                  estGroundCost: trip.estGroundCost,
                }}
                amendments={trip.amendments.map((a) => ({
                  id: a.id,
                  field: a.field,
                  oldValue: a.oldValue,
                  newValue: a.newValue,
                  reason: a.reason,
                  status: a.status,
                  requestedByName: a.requestedBy.name,
                }))}
                canPropose={
                  trip.requesterId === user.id ||
                  trip.attendees.some((x) => x.userId === user.id) ||
                  ["ADMIN", "TRAVEL_MANAGER"].includes(user.role)
                }
                canDecide={["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(user.role)}
              />
            </Card>
          )}

          {advisory && (
            <Card className={advisory.level === "RED" || advisory.level === "ORANGE" ? "border-red-200" : ""}>
              <h2 className="mb-2 text-sm font-semibold text-stone-700">
                Advisory — {countryName(trip.destinationCountry)}
              </h2>
              <StatusBadge status={advisory.level} />
              <p className="mt-2 text-sm font-medium">{advisory.headline}</p>
              {advisory.detail && (
                <p className="mt-1 text-sm text-stone-500">{advisory.detail}</p>
              )}
              {["ORANGE", "RED"].includes(advisory.level) &&
                (trip.advisoryAckAt ? (
                  <p className="mt-3 rounded bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                    ✓ Traveller acknowledged advisory{" "}
                    {dateShort(trip.advisoryAckAt)}
                  </p>
                ) : (
                  <p className="mt-3 rounded bg-amber-50 px-3 py-2 text-xs text-amber-700">
                    High-risk destination — traveller acknowledgement is pending.
                  </p>
                ))}
              {["ORANGE", "RED"].includes(advisory.level) &&
                !trip.advisoryAckAt &&
                (trip.requesterId === user.id ||
                  isAttendee ||
                  ["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) && (
                  <form action={acknowledgeAdvisory} className="mt-3">
                    <input type="hidden" name="tripId" value={trip.id} />
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      I acknowledge the advisory for this trip
                    </button>
                  </form>
                )}
            </Card>
          )}

          {health && (
            <Card>
              <h2 className="mb-2 text-sm font-semibold text-stone-700">
                Health advice — {countryName(trip.destinationCountry)}
              </h2>
              {health.vaccinations && (
                <p className="text-sm">
                  <span className="font-medium">Vaccinations:</span>{" "}
                  {health.vaccinations}
                </p>
              )}
              {health.malariaRisk && (
                <p className="text-sm text-amber-700">
                  ⚠ Malaria risk — carry prophylaxis.
                </p>
              )}
              {health.notes && (
                <p className="mt-1 text-xs text-stone-500">{health.notes}</p>
              )}
              {!trip.insuranceReference && policy?.requireInsurance && (
                <p className="mt-2 rounded bg-amber-50 px-3 py-2 text-xs text-amber-700">
                  Travel insurance reference missing — required before departure.
                </p>
              )}
              {trip.insuranceReference && (
                <p className="mt-2 text-xs text-emerald-700">
                  Insurance on file: {trip.insuranceReference}
                  {trip.insuranceProvider ? ` (${trip.insuranceProvider})` : ""}
                </p>
              )}
              {(trip.status === "APPROVED" ||
                trip.status === "COMPLETED") &&
                (trip.requesterId === user.id ||
                  isAttendee ||
                  ["ADMIN", "TRAVEL_MANAGER"].includes(user.role)) && (
                  <div className="mt-3 border-t border-stone-100 pt-3">
                    <InsuranceForm
                      tripId={trip.id}
                      provider={trip.insuranceProvider}
                      reference={trip.insuranceReference}
                      required={policy?.requireInsurance ?? false}
                    />
                  </div>
                )}
            </Card>
          )}

          {(trip.status === "APPROVED" || trip.status === "COMPLETED" || trip.advances.length > 0) && (
            <Card>
              <AdvanceSection
                tripId={trip.id}
                advances={trip.advances.map((a) => ({
                  id: a.id,
                  amount: a.amount,
                  currency: a.currency,
                  note: a.note,
                  status: a.status,
                  payouts: a.payouts.map((p) => ({
                    id: p.id,
                    provider: p.provider,
                    status: p.status,
                    reference: p.reference,
                    error: p.error,
                    createdAt: p.createdAt,
                  })),
                }))}
                defaultCurrency={trip.currency}
                canRequest={
                  trip.status === "APPROVED" &&
                  (trip.requesterId === user.id ||
                    ["ADMIN", "TRAVEL_MANAGER"].includes(user.role))
                }
                canDecide={["ADMIN", "TRAVEL_MANAGER"].includes(user.role)}
              />
            </Card>
          )}

          {trip.approvals.length > 0 && (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-stone-700">
                Approval history
              </h2>
              <ul className="space-y-3">
                {trip.approvals.map((a) => (
                  <li key={a.id} className="text-sm">
                    <p>
                      <span className="font-medium">{a.approver.name}</span>{" "}
                      <span
                        className={
                          a.decision === "APPROVED"
                            ? "text-emerald-600"
                            : "text-red-600"
                        }
                      >
                        {a.decision.toLowerCase()}
                      </span>
                    </p>
                    {a.comment && (
                      <p className="text-xs text-stone-500">“{a.comment}”</p>
                    )}
                    <p className="text-xs text-stone-400">{dateShort(a.createdAt)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
