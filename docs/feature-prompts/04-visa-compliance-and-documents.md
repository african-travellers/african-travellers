# Feature Prompt — Visa Compliance & Documents (Application Tracking + Vault)

> Priority: **Tier 1**. The MVP answers "what rule applies?" but not "what do I have to do to get the visa, and what documents are still valid?". This is the strongest Africa-specific differentiator and cheap to win with.

## Goal

Turn the visa guide into a **compliance workflow**: per-corridor application checklists + status tracking, a document vault with expiry alerts, and health/entry requirement context. Keep the existing `VisaRequirement` rule lookup untouched as the front door.

## Feature spec

### 1. Per-corridor application guidance
- Extend `VisaRequirement` with: `documents String?` (comma-separated; e.g. "passport_6mo,invitation,photos,hotel_voucher"), `processingDays String?`, `fees String?`, `validityDays Int?`, `entryRestrictions String?` (e.g. "e-visa must be printed"), `healthNote String?`.
- When a trip is submitted, the destination corridor auto-generates an `Application` checklist object on the trip page (read-only guidance) — no trip write needed.
- New page `/visa-guide/apply` (or a panel on the trip): passport country → destination → rule + documents + processing + fees + health note.

### 2. Document vault
- New model `TravelDocument`: `orgId`, `userId`, `type` (`PASSPORT | VISA | VACCINATION | PERMIT | OTHER`), `documentCountry String?` (issuing country), `documentNumber String?`, `issueDate DateTime?`, `expiryDate DateTime?`, `issuePath String?` (upload), `metadata Json?`, `createdAt`.
- Admin/traveller uploads a scan; fields can be entered manually or, once OCR ships (see AI prompt), extracted from the image.
- **Expiry engine**: reuse the passport-expiry alert pattern generalized to all document types — alerts at 90/60/30 days and on expiry (`DOCUMENT_EXPIRY`).
- **Corridor compatibility check**: when a trip is created, verify traveller has a `PASSPORT` document with `expiry > trip.endDate + 6 months` for the trip's passport-country; warn if missing or expiring in-window. Also surface visa documents for the destination that would be valid for the trip dates.
- A `Documents` tab on the team page per member; upload + manual entry.

### 3. Visa application tracking
- New model `VisaApplication`: `orgId`, `userId`, `tripId?`, `fromCountry`, `toCountry`, `status` (`NOT_STARTED | DOCUMENTS_GATHERED | SUBMITTED | BIOMETRIC | PROCESSING | APPROVED | REFUSED | ISSUED | PICKUP`), `documentsChecklist String?` (snapshot json), `embassy String?`, `appliedAt`, `expectedAt`, `decisionAt`, `notes String?`.
- Traveller/admin creates the application from the trip's corridor; status updates are appended and `AuditLog` `VISA_APPLICATION_UPDATED` entries written.
- **Cluster notifications**: missed expectedAt, or APPROVED visa expiring before trip end → warnings on trip + notifications to traveller + travel manager.
- Deadline guard: if trip start is before `expectedAt`, flag `Visas may not clear before departure`.

### 4. Health/entry context
- New reference data `CountryEntry`: `country`, `healthNote String?`, `currencyDeclarations String?`, `borderNotes String?`, `riskNote String?`, `lastCheckedAt DateTime?`, `source String?`.
- Surfaced with visa info on the visa guide + trip pages.

## Data model (Prisma)

```prisma
model TravelDocument {
  id              String   @id @default(cuid())
  orgId           String
  userId          String
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  type            String   // PASSPORT | VISA | VACCINATION | PERMIT | OTHER
  documentCountry String?
  documentNumber  String?
  issueDate       DateTime?
  expiryDate      DateTime?
  issuePath       String?
  metadata        String?  // JSON
  createdAt       DateTime @default(now())
}

model VisaApplication {
  id              String   @id @default(cuid())
  orgId           String
  userId          String
  tripId          String?
  fromCountry     String
  toCountry       String
  status          String   @default("NOT_STARTED")
  documentsChecklist String?
  embassy         String?
  appliedAt       DateTime?
  expectedAt      DateTime?
  decisionAt      DateTime?
  notes           String?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @default(now()) @updatedAt
}

model CountryEntry {
  id                 String   @id @default(cuid())
  country            String   @unique
  healthNote         String?
  currencyDeclarations String?
  borderNotes        String?
  riskNote           String?
  lastCheckedAt      DateTime?
  source             String?
}
// VisaRequirement: + documents, processingDays, fees, validityDays, entryRestrictions, healthNote
```

## Files

- Services: `src/lib/services/visa-applications.ts`, `src/lib/services/documents.ts`, extend `src/lib/services/jobs.ts` (doc expiry), corridor-compat check in `src/lib/services/trips.ts`
- Actions: `src/lib/actions/visa-applications.ts`, `src/lib/actions/documents.ts`
- Pages: visa guide (add application panel), trip page (application + document status), team page Documents tab, new reference-admin CRUD
- API: `GET|POST /api/documents`, `PATCH /api/documents/:id`, `GET|POST /api/visa/applications`, `PATCH /api/visa/applications/:id`
- Notifications: `DOCUMENT_EXPIRY` reuse + `VISA_APPLICATION_*` types
- Seed: `CountryEntry` + document checklists for top corridors in `prisma/seed.ts`
- Tests: `tests/visa-compliance.test.ts` (compatibility windows, expiry alert scheduling)

## Acceptance criteria

- [ ] Uploads clear a PASSPORT with 6-month validity post-trip for the corridor; warnings otherwise
- [ ] Visa application status flow works and surfaces expectedAt warnings on the trip
- [ ] Expiry engine alerts for all document types at 90/60/30 days
- [ ] Visa guide shows documents/fees/processing for seeded corridors
- [ ] Build passes; tests for document-expiry math and corridor compatibility

## Out of scope

Real embassy feeds, e-visa application submission via third-party APIs, blockchain-verified passports, OCR extraction (see AI prompt — designed to drop in).