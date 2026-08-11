import { PrismaClient, VisaRule } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

const AFRICAN = ["KE", "NG", "ZA", "GH", "EG", "ET", "RW", "TZ", "UG", "SN", "CI", "MA"];
const EAC = ["KE", "TZ", "UG", "RW"];
const ECOWAS = ["NG", "GH", "SN", "CI"];
const EXTERNAL = ["US", "GB", "AE", "CN"];

type Corridor = {
  from: string;
  to: string;
  rule: VisaRule;
  maxStayDays?: number;
  notes?: string;
  documents?: string;
  processingDays?: string;
  fees?: string;
  validityDays?: number;
  entryRestrictions?: string;
  healthNote?: string;
};

/**
 * Approximate visa rules for African business-travel corridors (demo data —
 * verify with official sources before travel). Generated from bloc membership
 * plus per-destination policies.
 */
function buildCorridors(): Corridor[] {
  const corridors: Corridor[] = [];

  const add = (c: Corridor) => {
    if (c.from !== c.to) corridors.push(c);
  };

  for (const from of AFRICAN) {
    for (const to of AFRICAN) {
      if (from === to) continue;

      if (EAC.includes(from) && EAC.includes(to)) {
        add({ from, to, rule: "VISA_FREE", maxStayDays: 180, notes: "EAC common market — ID or passport." });
        continue;
      }
      if (ECOWAS.includes(from) && ECOWAS.includes(to)) {
        add({ from, to, rule: "VISA_FREE", maxStayDays: 90, notes: "ECOWAS free movement protocol." });
        continue;
      }

      switch (to) {
        case "RW":
          add({ from, to, rule: "VISA_FREE", maxStayDays: 30, notes: "Rwanda is visa-free for all African nationals." });
          break;
        case "KE":
          add({ from, to, rule: "E_VISA", maxStayDays: 90, notes: "Kenya eTA — apply online at etakenya.go.ke before travel." });
          break;
        case "GH":
          add({ from, to, rule: "VISA_ON_ARRIVAL", maxStayDays: 30, notes: "Visa on arrival for AU member-state nationals." });
          break;
        case "ET":
          add({ from, to, rule: "E_VISA", maxStayDays: 30, notes: "Ethiopian e-visa via evisa.gov.et." });
          break;
        case "TZ":
          add({ from, to, rule: "VISA_ON_ARRIVAL", maxStayDays: 90, notes: "Visa on arrival; e-visa also available." });
          break;
        case "UG":
          add({ from, to, rule: "E_VISA", maxStayDays: 90, notes: "Ugandan e-visa via visas.immigration.go.ug." });
          break;
        case "SN":
          add({ from, to, rule: "VISA_FREE", maxStayDays: 90, notes: "Senegal is visa-free for most African nationals." });
          break;
        case "CI":
          add({ from, to, rule: "E_VISA", maxStayDays: 90, notes: "Pre-enrolment e-visa (snedai.com), collected at Abidjan airport." });
          break;
        case "ZA":
          if (from === "KE" || from === "GH") {
            add({ from, to, rule: "VISA_FREE", maxStayDays: 90, notes: "Visa waiver for ordinary passports." });
          } else {
            add({ from, to, rule: "VISA_REQUIRED", notes: "Apply via VFS Global; allow 10+ working days." });
          }
          break;
        case "EG":
          add({ from, to, rule: "VISA_REQUIRED", notes: "Embassy visa; some nationalities eligible for e-visa." });
          break;
        case "NG":
          add({ from, to, rule: "VISA_REQUIRED", notes: "Nigerian e-visa (visa on arrival approval) available for business travellers." });
          break;
        case "MA":
          if (from === "SN" || from === "CI") {
            add({ from, to, rule: "VISA_FREE", maxStayDays: 90 });
          } else {
            add({ from, to, rule: "VISA_REQUIRED", notes: "Electronic visa (acces-maroc.ma) for eligible nationalities." });
          }
          break;
      }
    }

    for (const to of EXTERNAL) {
      const notes: Record<string, string> = {
        US: "B1/B2 visa — book embassy interview early; waits can exceed 2 months.",
        GB: "UK Standard Visitor visa via VFS/TLScontact.",
        AE: "Visa via airline/hotel sponsor or online channels.",
        CN: "M (business) visa via Chinese Visa Application Service Center.",
      };
      add({ from, to, rule: "VISA_REQUIRED", notes: notes[to] });
    }
  }

  return corridors;
}

// Cat 4: compliance detail overrides for the main demo corridors.
const CORRIDOR_DETAILS: Record<
  string,
  Pick<
    Corridor,
    "documents" | "processingDays" | "fees" | "validityDays" | "entryRestrictions" | "healthNote"
  >
> = {
  "KE-NG": {
    documents: "passport_6mo,invitation,vaccination_yf,photos,hotel_voucher",
    processingDays: "e-visa pre-approval 3-7 business days",
    fees: "US$160 (single entry, business)",
    validityDays: 90,
    entryRestrictions: "e-visa approval must be printed before travel",
    healthNote: "Yellow fever certificate required on arrival",
  },
  "KE-ZA": {
    documents: "passport_6mo,return_ticket,accommodation,bank_statement",
    processingDays: "waiver immediate on arrival (visa-free)",
    fees: "None for visa-free entry",
    validityDays: 90,
    entryRestrictions: "Passport valid for 30+ days beyond stay",
  },
  "KE-ET": {
    documents: "passport_6mo,photos,itinerary",
    processingDays: "e-visa 3 business days",
    fees: "US$52 (30-day single entry)",
    validityDays: 30,
    entryRestrictions: "e-visa must be printed and carried",
  },
  "KE-GH": {
    documents: "passport_6mo,vaccination_yf,return_ticket",
    processingDays: "visa on arrival at Kotoka for AU nationals",
    fees: "US$150 (single entry)",
    validityDays: 30,
    healthNote: "Yellow fever certificate required",
  },
  "KE-EG": {
    documents: "passport_6mo,photos,hotel_voucher",
    processingDays: "3-5 business days",
    fees: "US$25 (single entry)",
    validityDays: 30,
    entryRestrictions: "30-day single-entry visa",
  },
  "KE-TZ": {
    documents: "passport_6mo,return_ticket",
    processingDays: "visa on arrival or e-visa 2 days",
    fees: "US$50",
    validityDays: 90,
  },
  "KE-UG": {
    documents: "passport_6mo,return_ticket",
    processingDays: "e-visa 3-4 business days",
    fees: "US$50",
    validityDays: 90,
  },
};

// Cat 4: per-destination entry context surfaced with visa info.
const COUNTRY_ENTRIES = [
  {
    country: "NG",
    healthNote: "Yellow fever certificate required on arrival; malaria chemoprophylaxis recommended.",
    currencyDeclarations: "Declare cash above US$10,000 equivalent on arrival.",
    borderNotes: "e-visa/visa-on-arrival approval letter must be presented at immigration.",
    riskNote: "Travel only within scheduled business areas; pre-arrange airport pickup.",
    source: "Seed (demo)",
  },
  {
    country: "ZA",
    healthNote: "No mandatory vaccinations; malaria risk in northern Limpopo/Kruger regions.",
    currencyDeclarations: "Declare cash above ZAR 25,000.",
    borderNotes: "Visa-free travellers: prove return funds (bank statement accepted).",
    riskNote: "Airport area caution advised.",
    source: "Seed (demo)",
  },
  {
    country: "ET",
    healthNote: "Yellow fever certificate required if arriving from an endemic country.",
    currencyDeclarations: "Declare foreign currency on arrival form.",
    borderNotes: "e-visa printed copy required at Bole International.",
    riskNote: "Travel after dark not recommended outside major hotels.",
    source: "Seed (demo)",
  },
  {
    country: "GH",
    healthNote: "Yellow fever certificate required on arrival.",
    currencyDeclarations: "Currency declaration form for large cash sums.",
    borderNotes: "Visa on arrival for AU nationals at Kotoka; carry a sponsor letter.",
    riskNote: "Use registered taxis after dark.",
    source: "Seed (demo)",
  },
  {
    country: "KE",
    healthNote: "Yellow fever not routinely required; antimalarials recommended.",
    currencyDeclarations: "Declare cash above US$5,000 equivalent.",
    borderNotes: "Kenya eTA must be approved before boarding.",
    riskNote: "Standard urban precautions.",
    source: "Seed (demo)",
  },
  {
    country: "TZ",
    healthNote: "Yellow fever certificate if arriving from endemic countries; malaria risk throughout.",
    borderNotes: "Visa on arrival for many nationalities; passport must be valid 6+ months.",
    riskNote: "Avoid unofficial street guides.",
    source: "Seed (demo)",
  },
  {
    country: "UG",
    healthNote: "Yellow fever certificate required; carry proof for exit checks.",
    borderNotes: "e-visa printed copy advised at Entebbe.",
    riskNote: "Confirm airport transfers in advance.",
    source: "Seed (demo)",
  },
];

async function main() {
  console.log("Clearing existing data…");
  await db.auditLog.deleteMany();
  await db.authToken.deleteMany();
  await db.payout.deleteMany();
  await db.booking.deleteMany();
  await db.advance.deleteMany();
  await db.emailOutbox.deleteMany();
  await db.department.deleteMany();
  await db.notification.deleteMany();
  await db.expense.deleteMany();
  await db.tripApproval.deleteMany();
  await db.trip.deleteMany();
  await db.perDiemRate.deleteMany();
  await db.travelPolicy.deleteMany();
  await db.tripTemplate.deleteMany();
  await db.customRole.deleteMany();
  await db.user.deleteMany();
  await db.organization.deleteMany();
  await db.visaRequirement.deleteMany();
  await db.countryEntry.deleteMany();
  await db.travelDocument.deleteMany();
  await db.visaApplication.deleteMany();
  await db.virtualCard.deleteMany();

  console.log("Seeding visa corridors…");
  const corridors = buildCorridors();
  await db.visaRequirement.createMany({
    data: corridors.map((c) => ({
      fromCountry: c.from,
      toCountry: c.to,
      rule: c.rule,
      maxStayDays: c.maxStayDays ?? null,
      notes: c.notes ?? null,
      documents: c.documents ?? null,
      processingDays: c.processingDays ?? null,
      fees: c.fees ?? null,
      validityDays: c.validityDays ?? null,
      entryRestrictions: c.entryRestrictions ?? null,
      healthNote: c.healthNote ?? null,
    })),
  });
  // Apply compliance details to the flagship corridors after createMany.
  for (const [key, det] of Object.entries(CORRIDOR_DETAILS)) {
    const [fromCountry, toCountry] = key.split("-");
    await db.visaRequirement.updateMany({
      where: { fromCountry, toCountry },
      data: {
        documents: det.documents,
        processingDays: det.processingDays,
        fees: det.fees,
        validityDays: det.validityDays,
        entryRestrictions: det.entryRestrictions ?? null,
        healthNote: det.healthNote ?? null,
      },
    });
  }
  console.log(`  ${corridors.length} corridors seeded.`);

  console.log("Seeding CountryEntry reference data…");
  await db.countryEntry.createMany({
    data: COUNTRY_ENTRIES.map((e) => ({
      ...e,
      lastCheckedAt: new Date(),
    })),
  });
  console.log(`  ${COUNTRY_ENTRIES.length} entry records seeded.`);

  console.log("Seeding demo organization…");
  const passwordHash = await bcrypt.hash("demo1234", 10);

  const org = await db.organization.create({
    data: {
      name: "SafariCo Logistics",
      country: "KE",
      baseCurrency: "KES",
      policy: {
        create: {
          autoApproveThreshold: 65000, // ≈ USD 500
          maxFlightCost: 195000,
          maxHotelPerNight: 26000,
          minAdvanceDays: 3,
          checkInIntervalDays: 1,
          checkInGraceHours: 8,
          requireInsurance: true,
          blockHighRiskDestinations: true,
        },
      },
      perDiemRates: {
        create: [
          { tier: 1, dailyRate: 19500 },
          { tier: 2, dailyRate: 13000 },
          { tier: 3, dailyRate: 7800 },
        ],
      },
    },
  });

  const [opsDept, salesDept] = await Promise.all([
    db.department.create({
      data: { orgId: org.id, name: "Operations", glCode: "6100", monthlyBudget: 250000 },
    }),
    db.department.create({
      data: { orgId: org.id, name: "Sales", glCode: "6200", monthlyBudget: 400000 },
    }),
  ]);

  const [admin, approver, traveller] = await Promise.all([
    db.user.create({
      data: {
        orgId: org.id,
        email: "admin@safarico.demo",
        passwordHash,
        name: "Amina Odhiambo",
        role: "ADMIN",
        grade: "Operations Director",
        payoutMethod: "BANK_TRANSFER",
        passportExpiry: new Date(Date.now() + 700 * 24 * 60 * 60 * 1000),
        passportCountry: "KE",
        departmentId: opsDept.id,
      },
    }),
    db.user.create({
      data: {
        orgId: org.id,
        email: "approver@safarico.demo",
        passwordHash,
        name: "David Kimani",
        role: "APPROVER",
        grade: "Finance Manager",
        payoutMethod: "MPESA",
        payoutPhone: "+254 722 000 111",
        passportExpiry: new Date(Date.now() + 120 * 24 * 60 * 60 * 1000),
        passportCountry: "KE",
        departmentId: opsDept.id,
      },
    }),
    db.user.create({
      data: {
        orgId: org.id,
        email: "traveller@safarico.demo",
        passwordHash,
        name: "Grace Wanjiru",
        role: "TRAVELLER",
        grade: "Senior Sales Executive",
        payoutMethod: "MPESA",
        payoutPhone: "+254 733 222 333",
        passportExpiry: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        passportCountry: "KE",
        departmentId: salesDept.id,
      },
    }),
  ]);

  // Grace reports to David (line manager for approval routing).
  await db.user.update({ where: { id: traveller.id }, data: { managerId: approver.id } });

  console.log("Seeding demo trips…");
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();

  // 1. Completed trip: Nairobi → Lagos, with expenses.
  const lagosTrip = await db.trip.create({
    data: {
      orgId: org.id,
      requesterId: traveller.id,
      purpose: "Q2 distributor onboarding, Lagos",
      originCity: "Nairobi",
      originCountry: "KE",
      destinationCity: "Lagos",
      destinationCountry: "NG",
      destinationTier: 1,
      startDate: new Date(now - 30 * day),
      endDate: new Date(now - 26 * day),
      currency: "KES",
      estFlightCost: 85000,
      estHotelCost: 60000,
      estGroundCost: 15000,
      status: "COMPLETED",
      policyFlags:
        "Total 160000 KES exceeds auto-approve threshold of 65000 KES",
      createdAt: new Date(now - 40 * day),
    },
  });
  await db.tripApproval.create({
    data: {
      tripId: lagosTrip.id,
      approverId: approver.id,
      decision: "APPROVED",
      comment: "Key account — approved despite threshold.",
      createdAt: new Date(now - 38 * day),
    },
  });
  await db.expense.createMany({
    data: [
      { tripId: lagosTrip.id, userId: traveller.id, category: "FLIGHT", amount: 82500, currency: "KES", note: "KQ 532 return", createdAt: new Date(now - 29 * day) },
      { tripId: lagosTrip.id, userId: traveller.id, category: "ACCOMMODATION", amount: 380, currency: "USD", note: "4 nights, Victoria Island", createdAt: new Date(now - 27 * day) },
      { tripId: lagosTrip.id, userId: traveller.id, category: "GROUND_TRANSPORT", amount: 95000, currency: "NGN", note: "Airport transfers + client visits", createdAt: new Date(now - 26 * day) },
      { tripId: lagosTrip.id, userId: traveller.id, category: "MEALS", amount: 6800, currency: "KES", createdAt: new Date(now - 26 * day) },
    ],
  });

  // 2. Approved upcoming trip: Nairobi → Kigali (auto-approved, under threshold).
  await db.trip.create({
    data: {
      orgId: org.id,
      requesterId: traveller.id,
      purpose: "Kigali partner workshop",
      originCity: "Nairobi",
      originCountry: "KE",
      destinationCity: "Kigali",
      destinationCountry: "RW",
      destinationTier: 2,
      startDate: new Date(now + 14 * day),
      endDate: new Date(now + 16 * day),
      currency: "KES",
      estFlightCost: 32000,
      estHotelCost: 24000,
      estGroundCost: 5000,
      status: "APPROVED",
      autoApproved: true,
      createdAt: new Date(now - 2 * day),
    },
  });

  // 3. Pending approval: Nairobi → Cairo, over threshold.
  await db.trip.create({
    data: {
      orgId: org.id,
      requesterId: traveller.id,
      purpose: "Cairo trade fair — new supplier scouting",
      originCity: "Nairobi",
      originCountry: "KE",
      destinationCity: "Cairo",
      destinationCountry: "EG",
      destinationTier: 1,
      startDate: new Date(now + 21 * day),
      endDate: new Date(now + 25 * day),
      currency: "USD",
      estFlightCost: 780,
      estHotelCost: 520,
      estGroundCost: 150,
      status: "PENDING_APPROVAL",
      policyFlags:
        "Total 187050 KES exceeds auto-approve threshold of 65000 KES",
      createdAt: new Date(now - 1 * day),
    },
  });

  // 4. Rejected: last-minute Johannesburg request.
  const jnbTrip = await db.trip.create({
    data: {
      orgId: org.id,
      requesterId: traveller.id,
      purpose: "Joburg conference (late request)",
      originCity: "Nairobi",
      originCountry: "KE",
      destinationCity: "Johannesburg",
      destinationCountry: "ZA",
      destinationTier: 1,
      startDate: new Date(now - 8 * day),
      endDate: new Date(now - 5 * day),
      currency: "KES",
      estFlightCost: 98000,
      estHotelCost: 84000,
      estGroundCost: 12000,
      status: "REJECTED",
      policyFlags: [
        "Total 194000 KES exceeds auto-approve threshold of 65000 KES",
        "Booked 1 day(s) in advance — policy requires 3",
      ].join("\n"),
      createdAt: new Date(now - 10 * day),
    },
  });
  await db.tripApproval.create({
    data: {
      tripId: jnbTrip.id,
      approverId: admin.id,
      decision: "REJECTED",
      comment: "Too late to book at reasonable fares — attend virtually.",
      createdAt: new Date(now - 9 * day),
    },
  });

  // 5. In progress right now: Nairobi → Kigali (shows in "Travelling now").
  const kigaliTrip = await db.trip.create({
    data: {
      orgId: org.id,
      requesterId: traveller.id,
      purpose: "Kigali partner workshop",
      originCity: "Nairobi",
      originCountry: "KE",
      destinationCity: "Kigali",
      destinationCountry: "RW",
      destinationTier: 2,
      startDate: new Date(now - 1 * day),
      endDate: new Date(now + 2 * day),
      currency: "KES",
      estFlightCost: 42000,
      estHotelCost: 18000,
      estGroundCost: 4000,
      status: "APPROVED",
      emergencyContact: "Peter Wanjiru +254 700 111 222",
      createdAt: new Date(now - 6 * day),
    },
  });
  await db.tripApproval.create({
    data: {
      tripId: kigaliTrip.id,
      approverId: approver.id,
      decision: "APPROVED",
      comment: "Within budget — approved.",
      createdAt: new Date(now - 5 * day),
    },
  });

  console.log("Seeding trip attendees…");
  // Backfill: every existing trip gets its requester as a REQUESTER attendee
  // (single-traveller trips read identically, group trips add ATTENDEE rows).
  const allTrips = await db.trip.findMany({ select: { id: true, requesterId: true } });
  for (const t of allTrips) {
    await db.tripAttendee.upsert({
      where: { tripId_userId: { tripId: t.id, userId: t.requesterId } },
      update: { role: "REQUESTER" },
      create: { tripId: t.id, userId: t.requesterId, role: "REQUESTER", currency: "KES" },
    });
  }
  const secondMember = await db.user.findFirst({
    where: { orgId: org.id, id: { notIn: [traveller.id, admin.id, approver.id] } },
  });
  if (secondMember) {
    // Group trip demo: traveller + a teammate splitting a Nairobi→Dar trip.
    const groupTrip = await db.trip.create({
      data: {
        orgId: org.id,
        requesterId: traveller.id,
        purpose: "Team offsite — Dar es Salaam (2 attendees)",
        originCity: "Nairobi",
        originCountry: "KE",
        destinationCity: "Dar es Salaam",
        destinationCountry: "TZ",
        destinationTier: 1,
        startDate: new Date(now + 30 * day),
        endDate: new Date(now + 33 * day),
        currency: "KES",
        estFlightCost: 70000,
        estHotelCost: 40000,
        estGroundCost: 10000,
        autoApproved: false,
        status: "PENDING_APPROVAL",
        createdAt: new Date(now),
        attendees: {
          create: [
            {
              userId: traveller.id,
              role: "REQUESTER",
              currency: "KES",
              allocatedFlight: 40000,
              allocatedHotel: 20000,
              allocatedGround: 5000,
            },
            {
              userId: secondMember.id,
              role: "ATTENDEE",
              currency: "KES",
              allocatedFlight: 30000,
              allocatedHotel: 20000,
              allocatedGround: 5000,
            },
          ],
        },
      },
    });
  }

  console.log("Seeding duty-of-care reference data…");
  await db.travelAdvisory.upsert({
    where: { country: "NG" },
    update: {},
    create: {
      country: "NG", level: "YELLOW", headline: "Exercise increased caution in parts of Nigeria",
      detail: "Civil unrest and crime in parts of Lagos and the North-East; avoid non-essential travel to high-risk areas.",
    },
  });
  await db.travelAdvisory.upsert({
    where: { country: "ET" },
    update: {},
    create: {
      country: "ET", level: "ORANGE", headline: "Heightened security alert — Ethiopian checkpoints",
      detail: "Localised demonstrations and checkpoint delays; confirm routes with the security guide before moving.",
    },
  });
  await db.travelAdvisory.upsert({
    where: { country: "EG" },
    update: {},
    create: {
      country: "EG", level: "YELLOW", headline: "General caution for travellers in Egypt",
      detail: "Standard caution; avoid border zones with Libya/Sudan.",
    },
  });
  await db.countryHealthRequirement.upsert({
    where: { country: "NG" },
    update: {},
    create: { country: "NG", vaccinations: "Yellow fever (certificate required at entry), Typhoid, Hepatitis A", malariaRisk: true, notes: "High malaria transmission — carry prophylaxis." },
  });
  await db.countryHealthRequirement.upsert({
    where: { country: "TZ" },
    update: {},
    create: { country: "TZ", vaccinations: "Yellow fever (if arriving from endemic country), Typhoid", malariaRisk: true, notes: "Malaria risk countrywide below 1800m." },
  });
  await db.countryHealthRequirement.upsert({
    where: { country: "RW" },
    update: {},
    create: { country: "RW", vaccinations: "Typhoid, Hepatitis A", malariaRisk: true, notes: "Malaria risk in most areas outside Kigali." },
  });
  await db.countryHealthRequirement.upsert({
    where: { country: "KE" },
    update: {},
    create: { country: "KE", vaccinations: "Yellow fever (if arriving from endemic country), Typhoid, Hepatitis A", malariaRisk: true, notes: "Malaria risk across much of the country." },
  });

  console.log("Seeding trip check-ins…");
  const activeTrips = await db.trip.findMany({
    where: { status: { in: ["APPROVED", "COMPLETED"] } },
    select: { id: true, requesterId: true, startDate: true, endDate: true },
    take: 3,
  });
  for (const t of activeTrips) {
    const totalDays = Math.max(1, Math.round((t.endDate.getTime() - t.startDate.getTime()) / 86400000));
    const schedule = [
      { scheduleKey: "START", dueAt: new Date(t.startDate.getTime()) },
      ...(totalDays > 1
        ? [{ scheduleKey: "DAY_1", dueAt: new Date(t.startDate.getTime() + 86400000) }]
        : []),
      { scheduleKey: "END", dueAt: new Date(t.endDate.getTime()) },
    ];
    await db.tripCheckIn.createMany({
      data: schedule.map((s) => ({
        tripId: t.id,
        userId: t.requesterId,
        scheduleKey: s.scheduleKey,
        dueAt: s.dueAt,
      })),
    });
  }
  // Demo: one responded check-in (the in-progress Kigali trip) + one missed.
  const demoActive = await db.trip.findFirst({
    where: { status: "APPROVED", requesterId: traveller.id },
    select: { id: true },
  });
  if (demoActive) {
    const pending = await db.tripCheckIn.findFirst({
      where: { tripId: demoActive.id, respondedAt: null },
      orderBy: { dueAt: "asc" },
    });
    if (pending) {
      await db.tripCheckIn.update({
        where: { id: pending.id },
        data: { respondedAt: new Date(), response: "OK" },
      });
    }
    await db.sosAlert.create({
      data: {
        orgId: org.id,
        userId: traveller.id,
        tripId: demoActive.id,
        status: "OPEN",
        detail: "Feeling unwell — requesting hotel pickup assistance.",
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      },
    });
  }

  console.log("Seeding tax rules…");
  // VAT / withholding reference for the main African trading corridors
  // (approximate standard rates — verify against official gazetted rates).
  const taxRules = [
    { country: "KE", vatRate: 0.16, withholdingRate: 0.05, withholdingApplies: "DOMESTIC", notes: "Kenya VAT 16%, WHT 5% domestic supplies." },
    { country: "NG", vatRate: 0.075, withholdingRate: 0.1, withholdingApplies: "DOMESTIC", notes: "Nigeria VAT 7.5%, WHT 10%." },
    { country: "GH", vatRate: 0.15, withholdingRate: 0.075, withholdingApplies: "DOMESTIC", notes: "Ghana VAT 15% (incl. NHIL+GETF), WHT 7.5%." },
    { country: "ZA", vatRate: 0.15, notes: "South Africa VAT 15%." },
    { country: "UG", vatRate: 0.18, withholdingRate: 0.06, withholdingApplies: "DOMESTIC", notes: "Uganda VAT 18%, WHT 6% on services." },
    { country: "TZ", vatRate: 0.18, notes: "Tanzania VAT 18%." },
    { country: "ET", vatRate: 0.15, notes: "Ethiopia VAT 15%." },
    { country: "EG", vatRate: 0.14, withholdingRate: 0.15, withholdingApplies: "INTERNATIONAL", notes: "Egypt VAT 14%." },
    { country: "RW", vatRate: 0.18, notes: "Rwanda VAT 18%." },
  ];
  for (const t of taxRules) {
    await db.taxRule.upsert({
      where: { country: t.country },
      update: { vatRate: t.vatRate, notes: t.notes },
      create: t as (typeof taxRules)[number],
    });
  }

  console.log("Seeding notifications…");
  await db.notification.createMany({
    data: [
      {
        orgId: org.id,
        userId: traveller.id,
        type: "TRIP_APPROVED",
        message: "Your trip to Kigali was approved by David Kimani.",
        tripId: kigaliTrip.id,
        createdAt: new Date(now - 5 * day),
      },
      {
        orgId: org.id,
        userId: traveller.id,
        type: "TRIP_REJECTED",
        message: "Your trip to Johannesburg was rejected by Amina Odhiambo: \"Too late to book at reasonable fares — attend virtually.\"",
        tripId: jnbTrip.id,
        createdAt: new Date(now - 9 * day),
      },
      {
        orgId: org.id,
        userId: admin.id,
        type: "TRIP_SUBMITTED",
        message: "Grace Wanjiru requested a trip to Accra, GH — pending approval.",
        createdAt: new Date(now - 1 * day),
      },
      {
        orgId: org.id,
        userId: approver.id,
        type: "TRIP_SUBMITTED",
        message: "Grace Wanjiru requested a trip to Accra, GH — pending approval.",
        createdAt: new Date(now - 1 * day),
      },
      {
        orgId: org.id,
        userId: traveller.id,
        type: "DOCUMENT_EXPIRY",
        message: "Your passport expires in about 2 months — renew it before booking international travel.",
        createdAt: new Date(now - 2 * day),
      },
    ],
  });

  // Cat 4: document vault + visa application tracking demo data.
  console.log("Seeding document vault & visa applications…");
  const interestingTrip = await db.trip.findFirst({
    where: { orgId: org.id, destinationCountry: "NG", status: { not: "REJECTED" } },
  });
  await db.travelDocument.createMany({
    data: [
      {
        orgId: org.id,
        userId: admin.id,
        type: "PASSPORT",
        documentCountry: "KE",
        documentNumber: "A1234567",
        issueDate: new Date("2022-06-01"),
        expiryDate: new Date(Date.now() + 700 * 24 * 60 * 60 * 1000),
      },
      {
        orgId: org.id,
        userId: traveller.id,
        type: "PASSPORT",
        documentCountry: "KE",
        documentNumber: "KE887766",
        issueDate: new Date("2021-11-15"),
        expiryDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      },
      {
        orgId: org.id,
        userId: traveller.id,
        type: "VACCINATION",
        documentCountry: "KE",
        documentNumber: "YF-23001",
        issueDate: new Date("2023-02-10"),
        expiryDate: new Date("2033-02-10"),
      },
      {
        orgId: org.id,
        userId: approver.id,
        type: "VISA",
        documentCountry: "KE",
        documentNumber: "ZA-V-5521",
        issueDate: new Date("2024-01-20"),
        expiryDate: new Date(Date.now() + 40 * 24 * 60 * 60 * 1000),
      },
    ],
  });

  if (interestingTrip) {
    await db.visaApplication.create({
      data: {
        orgId: org.id,
        userId: traveller.id,
        tripId: interestingTrip.id,
        fromCountry: "KE",
        toCountry: "NG",
        status: "PROCESSING",
        documentsChecklist: "passport_6mo,invitation,vaccination_yf,photos,hotel_voucher",
        embassy: "Nigerian High Commission, Nairobi",
        expectedAt: new Date(now + 3 * day),
        notes: "Business e-visa via VFS.",
        createdAt: new Date(now - 2 * day),
      },
    });
  }

  // Cat 5: payout lineage + virtual card demo data.
  console.log("Seeding payments & virtual cards…");
  const approvedTrip = await db.trip.findFirst({
    where: { orgId: org.id, status: "APPROVED" },
  });
  if (approvedTrip) {
    const advance = await db.advance.create({
      data: {
        tripId: approvedTrip.id,
        requesterId: traveller.id,
        amount: 30000,
        currency: "KES",
        note: "Demo advance — Lagos travel funds",
        status: "PAID",
        decidedById: admin.id,
        createdAt: new Date(now - 5 * day),
      },
    });
    await db.payout.createMany({
      data: [
        {
          advanceId: advance.id,
          provider: "MPESA",
          status: "SENT",
          reference: `adv:${advance.id}:1`,
          error: null,
          createdAt: new Date(now - 5 * day),
        },
        {
          advanceId: advance.id,
          provider: "MPESA",
          status: "FAILED",
          reference: `adv:${advance.id}:2`,
          error: "Daraja B2C 500 — insufficient till balance (sandbox).",
          createdAt: new Date(now - 1 * day),
        },
      ],
    });
  }
  await db.virtualCard.create({
    data: {
      orgId: org.id,
      userId: traveller.id,
      provider: "STUB",
      externalId: "STUB-A1B2C3D4",
      last4: "4821",
      status: "ACTIVE",
      spendLimit: 100000,
      expiresAt: new Date(now + 365 * day),
    },
  });

  // Cat 6: sample trip template + custom role.
  console.log("Seeding templates & custom roles…");
  await db.tripTemplate.create({
    data: {
      orgId: org.id,
      name: "Monthly Lagos office visit",
      purpose: "Quarterly client kickoff at the Lagos HQ",
      originCity: "Nairobi",
      originCountry: "KE",
      destinationCity: "Lagos",
      destinationCountry: "NG",
      destinationTier: 1,
      estFlightCost: 450,
      estHotelCost: 300,
      estGroundCost: 80,
      currency: org.baseCurrency,
      defaultStartOffsetDays: 5,
      defaultDurationDays: 3,
      attendanceRoles: "TRAVELLER,APPROVER",
      creatorId: admin.id,
    },
  });
  if (!(await db.customRole.findFirst({ where: { orgId: org.id } }))) {
    await db.customRole.create({
      data: {
        orgId: org.id,
        name: "Regional finance",
        permissions: "payments.execute,expense.report.manage,trips.approve",
      },
    });
  }

  console.log("Done. Demo logins (password: demo1234):");
  console.log("  admin@safarico.demo      — Admin");
  console.log("  approver@safarico.demo   — Approver");
  console.log("  traveller@safarico.demo  — Traveller");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
