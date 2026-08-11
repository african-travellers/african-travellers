# Feature Prompt — Duty of Care & Trip Safety

> Priority: **Tier 1**. Enterprise buyers pick platforms on safety + audit, not just cost. The MVP has travelling-now + passport expiry + emergency contact; add active in-trip safety tooling.

## Goal

Give orgs a proactive safety layer: scheduled check-ins, an SOS path, destination advisories, health/insurance context, and a change (amendment) workflow for trips after approval.

## Feature spec

### 1. Traveller check-in ladder
- New model `TripCheckIn`: `tripId`, `userId`, `scheduleKey` (e.g. `START`, `MID`, `END` or daily `DAY_3`), `dueAt`, `respondedAt DateTime?`, `response` (`OK | NEEDS_HELP | NO_RESPONSE`), `createdAt`.
- On trip approval, generate check-in due times: at start, then every N days (org config `checkInIntervalDays`, default 1), plus forced check-in at end.
- Who sees: traveller responds; travel manager / emergency contact sees status board. Missed check-in (no response in `checkInGraceHours`, default 8) → notifies admins + emergency contact.
- UI: trip page shows a timeline + "I'm safe" button; a new `Duty of care` panel on dashboard lists active trips, next due check-in, and overdue counts.

### 2. SOS / emergency path
- `SosAlert`: `userId`, `tripId?`, `status` (`OPEN | RESOLVED`), `detail`, `resolvedById`, `timestamps`.
- One-tap SOS on mobile + web trip page opens alert, notifies emergency contact + travel manager + admins (in-app + outbox + push on mobile), and records `AuditLog` `SOS_RAISED` / `SOS_RESOLVED`.
- Emergency contact is already on the trip; add per-trip `insuranceReference` and `insuranceProvider` (see #4).

### 3. Destination advisories & guidance
- Feature hook: next to visa guide, an `Advisory` feed on the trip page sourced from edits to a seeded table `TravelAdvisory` (`country`, `level` = `GREEN|YELLOW|ORANGE|RED`, `source`, `headline`, `detail`, `publishedAt`, `updatedAt`).
- If any advisory for destination country is `ORANGE` or `RED` when a trip is submitted → warning flag on the trip (soft lock: policy `blockHighRiskDestinations` may force manual approval regardless of auto-approve threshold).
- Ability to mark "traveller acknowledged advisory" (`Trip.advisoryAckAt DateTime?`).

### 4. Health & insurance pack
- Extend trip with health context: `healthNotes String?` prior conditions, `vaccinationsRequired String?`, `insuranceProvider String?`, `insuranceReference String?`, `insuranceVerifiedAt DateTime?`.
- Reference data `CountryHealthRequirement`: `country`, `vaccinations` (e.g. yellow fever), `malariaRisk Boolean`, `notes`.
- On trip approval, if insuranceReference missing → warning (trave uses org `travelPolicy` field `requireInsurance Boolean @default(true)`).

### 5. Trip amendments
- `TripAmendment`: `tripId`, `requestedById`, `field` (DATES | DESTINATION | COSTS | OTHER), `oldValue`, `newValue`, `reason`, `status` (`PENDING | APPROVED | REJECTED`), `decidedById`, `decidedAt`, `createdAt`.
- Approved trips can propose amendments; amendment goes through the same approval chain; on approval the Trip row is updated and travelers notified; on dates change, check-ins regenerate; on destination change, re-run visa + advisory + policy checks (`re-evaluatePolicy` flag output preserved).
- Audit: `TRIP_AMENDED` / `TRIP_AMENDMENT_*` entries.

## Data model (Prisma)

```prisma
model TripCheckIn {
  id          String   @id @default(cuid())
  tripId      String
  trip        Trip     @relation(fields: [tripId], references: [id], onDelete: Cascade)
  userId      String
  dueAt       DateTime
  respondedAt DateTime?
  response    String?  // OK | NEEDS_HELP | NO_RESPONSE
  reminderSentAt DateTime?
}

model SosAlert {
  id           String   @id @default(cuid())
  orgId        String
  userId       String
  tripId       String?
  status       String   @default("OPEN") // OPEN | RESOLVED
  detail       String?
  resolvedById String?
  resolvedAt   DateTime?
  createdAt    DateTime @default(now())
}

model TravelAdvisory {
  id          String @id @default(cuid())
  country     String
  level       String // GREEN|YELLOW|ORANGE|RED
  source      String @default("ORG_MANUAL")
  headline    String
  detail      String
  publishedAt DateTime @default(now())
  updatedAt   DateTime @default(now())
}

model CountryHealthRequirement {
  id             String @id @default(cuid())
  country        String
  vaccinations   String? // comma-separated
  malariaRisk    Boolean @default(false)
  notes          String?
  @@unique([country])
}

model TripAmendment {
  id          String   @id @default(cuid())
  tripId      String
  trip        Trip     @relation(fields: [tripId], references: [id], onDelete: Cascade)
  requestedById String
  field       String
  oldValue    String
  newValue    String
  reason      String
  status      String   @default("PENDING") // PENDING | APPROVED | REJECTED
  decidedById String?
  decidedAt   DateTime?
  createdAt   DateTime @default(now())
}
// Trip: + advisoryAckAt DateTime?, insuranceProvider String?, insuranceReference String?, insuranceVerifiedAt DateTime?
// TravelPolicy: + checkInIntervalDays Int @default(1), checkInGraceHours Int @default(8), requireInsurance Boolean @default(true), blockHighRiskDestinations Boolean @default(false)
```

## Files

- Services: `src/lib/services/duty-of-care.ts` (check-ins, SOS, advisory checks), extend `jobs.ts` (check-in due reminders, missed check-in alerts, advisory re-check), `src/lib/services/amendments.ts`
- Actions: `src/lib/actions/checkins.ts`, `src/lib/actions/sos.ts`, `src/lib/actions/amendments.ts`
- Pages: trip detail (+ check-in timeline, SOS button, amendment panel), new `(app)/duty-of-care` page (in-trip board), dashboard "Duty of care" widget
- `TravelPolicy` form fields on Policy page; advisory + health CRUD (admin) under a `Reference`/`Visa guide` section or Policy page
- API: `POST /api/trips/:id/checkin`, `POST /api/sos`, `GET /api/duty-of-care/overview`, `POST /api/trips/:id/amendments`
- Notifications: add `CHECKIN_DUE`, `CHECKIN_MISSED`, `SOS_RAISED`, `SOS_RESOLVED`, `AMENDMENT_*` types

## Acceptance criteria

- [ ] Check-in schedule generated on approval; reminders fire and missed check-ins escalate
- [ ] SOS creates alert + notifies emergency contact/manager + audit entry; resolvable
- [ ] Advisory level blocks auto-approval when ORANGE/RED if policy set; ack flow required
- [ ] Insurance missing → warning on approve when `requireInsurance`
- [ ] Amendment workflow updates trip, re-runs checks/codes, and notifies attendees
- [ ] Build passes; tests for check-in scheduling, advisory gating, amendment application

## Out of scope

Live geo-location tracking (privacy), real-time advisory feeds from FCDO/DOS APIs, insurance document OCR (see documents prompt), SMS carrier integration.