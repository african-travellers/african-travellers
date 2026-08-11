// Shapes returned by the REST API, matching what the desktop client renders.
import type {
  Expense,
  ExpenseReport,
  Organization,
  PerDiemRate,
  TravelPolicy,
  Trip,
  TripApproval,
  User,
  VisaRequirement,
} from "@prisma/client";

export function serializeUser(user: User, org?: Organization | null) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    grade: user.grade ?? undefined,
    payoutMethod: user.payoutMethod,
    payoutPhone: user.payoutPhone ?? undefined,
    passportExpiry: user.passportExpiry?.toISOString(),
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    organizationId: user.orgId,
    ...(org ? { organization: serializeOrg(org) } : {}),
  };
}

export function serializeOrgSettings(
  policy?: TravelPolicy | null,
  perDiemRates: PerDiemRate[] = []
) {
  const tier = (n: number) =>
    perDiemRates.find((r) => r.tier === n)?.dailyRate ?? 0;
  return {
    autoApproveThreshold: policy?.autoApproveThreshold ?? 500,
    maxFlightCost: policy?.maxFlightCost ?? 1500,
    maxHotelPerNight: policy?.maxHotelPerNight ?? 200,
    minAdvanceDays: policy?.minAdvanceDays ?? 3,
    approvalLevels: policy?.approvalLevels ?? 1,
    perDiemRates: { tier1: tier(1), tier2: tier(2), tier3: tier(3) },
    // Not yet configurable — static MVP defaults.
    requireReceipts: true,
    allowAdvances: false,
    notificationEmail: "",
    notificationWhatsApp: false,
  };
}

export function serializeOrg(
  org: Organization & {
    policy?: TravelPolicy | null;
    perDiemRates?: PerDiemRate[];
    _count?: { users: number };
  }
) {
  return {
    id: org.id,
    name: org.name,
    country: org.country,
    baseCurrency: org.baseCurrency,
    logoUrl: org.logoPath ?? undefined,
    status: "ACTIVE" as const,
    plan: "FREE" as const,
    settings: serializeOrgSettings(org.policy, org.perDiemRates ?? []),
    subscription: {
      plan: "FREE" as const,
      status: "ACTIVE" as const,
      seatsUsed: org._count?.users ?? 0,
      seatsLimit: 50,
    },
    createdAt: org.createdAt.toISOString(),
    updatedAt: org.updatedAt.toISOString(),
  };
}

export function serializeTrip(
  trip: Trip & {
    requester?: User;
    approvals?: (TripApproval & { approver?: User })[];
    expenses?: (Expense & { user?: User })[];
  }
) {
  return {
    id: trip.id,
    organizationId: trip.orgId,
    requesterId: trip.requesterId,
    requester: trip.requester ? serializeUser(trip.requester) : undefined,
    purpose: trip.purpose,
    originCity: trip.originCity,
    originCountry: trip.originCountry,
    destinationCity: trip.destinationCity,
    destinationCountry: trip.destinationCountry,
    destinationTier: trip.destinationTier,
    startDate: trip.startDate.toISOString(),
    endDate: trip.endDate.toISOString(),
    currency: trip.currency,
    estFlightCost: trip.estFlightCost,
    estHotelCost: trip.estHotelCost,
    estGroundCost: trip.estGroundCost,
    estTotalCost: trip.estFlightCost + trip.estHotelCost + trip.estGroundCost,
    status: trip.status,
    policyFlags: trip.policyFlags,
    autoApproved: trip.autoApproved,
    approvalStage: trip.approvalStage,
    emergencyContact: trip.emergencyContact ?? undefined,
    createdAt: trip.createdAt.toISOString(),
    updatedAt: trip.updatedAt.toISOString(),
    approvals: trip.approvals?.map(serializeApproval),
    expenses: trip.expenses?.map(serializeExpense),
  };
}

export function serializeApproval(a: TripApproval & { approver?: User }) {
  return {
    id: a.id,
    tripId: a.tripId,
    approverId: a.approverId,
    approver: a.approver ? serializeUser(a.approver) : undefined,
    decision: a.decision,
    comment: a.comment ?? undefined,
    createdAt: a.createdAt.toISOString(),
  };
}

export function serializeExpense(
  e: Expense & { user?: User; trip?: Trip & { requester?: User } }
) {
  return {
    id: e.id,
    tripId: e.tripId,
    // Slim trip summary (avoids circular serializeTrip <-> serializeExpense inference).
    trip: e.trip
      ? {
          id: e.trip.id,
          purpose: e.trip.purpose,
          destinationCity: e.trip.destinationCity,
          destinationCountry: e.trip.destinationCountry,
          status: e.trip.status,
          currency: e.trip.currency,
          requester: e.trip.requester ? serializeUser(e.trip.requester) : undefined,
        }
      : undefined,
    userId: e.userId,
    user: e.user ? serializeUser(e.user) : undefined,
    category: e.category,
    amount: e.amount,
    currency: e.currency,
    note: e.note ?? undefined,
    receiptUrl: e.receiptPath ?? undefined,
    createdAt: e.createdAt.toISOString(),
  };
}

export function serializeVisa(v: VisaRequirement) {
  return {
    id: v.id,
    fromCountry: v.fromCountry,
    toCountry: v.toCountry,
    rule: v.rule,
    maxStayDays: v.maxStayDays ?? undefined,
    notes: v.notes ?? undefined,
  };
}

export function serializeExpenseReport(
  r: ExpenseReport & {
    trip?: Trip;
    requester?: User;
    expenses?: (Expense & { user?: User })[];
  }
) {
  return {
    id: r.id,
    organizationId: r.orgId,
    tripId: r.tripId,
    trip: r.trip
      ? {
          id: r.trip.id,
          originCity: r.trip.originCity,
          destinationCity: r.trip.destinationCity,
          destinationCountry: r.trip.destinationCountry,
          status: r.trip.status,
        }
      : undefined,
    requester: r.requester ? serializeUser(r.requester) : undefined,
    status: r.status,
    note: r.note ?? undefined,
    policyFlags: r.policyFlags,
    totalAmount: r.totalAmount,
    perDiemEntitlement: r.perDiemEntitlement,
    advancesPaid: r.advancesPaid,
    balance: r.balance,
    currency: r.currency,
    submittedAt: r.submittedAt?.toISOString(),
    decidedById: r.decidedById ?? undefined,
    decidedAt: r.decidedAt?.toISOString(),
    decisionNote: r.decisionNote ?? undefined,
    reimbursedAt: r.reimbursedAt?.toISOString(),
    reimbursementReference: r.reimbursementReference ?? undefined,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    expenses: r.expenses?.map(serializeExpense),
  };
}
