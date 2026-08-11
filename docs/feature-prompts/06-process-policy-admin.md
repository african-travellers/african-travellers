# Feature Prompt — Process, Policy & Admin Capabilities

> Priority: **Tier 2**. Streamlines how organisations run travel: smarter routing, repeat trips, faster onboarding, and finer permission control — the operational glue an actual company needs day-to-day.

## Goal

Add the operational features that make the platform runnable for real orgs: manager-first approval routing, recurring trip templates, bulk/CSV onboarding, extendable custom roles, and sub-organisation structures. Prioritise manager routing + recurring trips (highest daily-use value), then bulk import and custom roles; sub-orgs are consciously a phase-2 hardening item.

## Feature spec

### 1. Manager-first approval routing (high value)
- `User.managerId` already exists; today used only for notifications. Wire it into approval flow:
  - On trip submit, determine approver set; if `managerId` present, the manager is notified/face first (as APPROVER role only if they have an approver-grade role, else they get a "notify-only" role). Provide fallback to org's `approverIds()` when no manager chain resolves; document policy `managerApprovalRequired Boolean @default(false)` in TravelPolicy.
- Show "approval path" preview on the trip (manager → level 2 chain) and each approver sees only steps assigned to them.

### 2. Recurring trips & templates
- New `TripTemplate`: `orgId`, `name`, `purpose`, `origin*`, `destination*`, `destinationTier`, `estFlightCost`, `estHotelCost`, `estGroundCost`, `currency`, `defaultStartOffsetDays` (e.g. 5 working days after approval), `defaultDurationDays`, `attendanceRoles String?`, `creatorId`, `createdAt`, `updatedAt`.
- UI: template CRUD (Admin/TravelManager) with "Start trip from template" that pre-fills the request form.
- Optional recurrence: a trip can be created on a schedule (cron-ish job): `@monthly` reuse existing trip dates minus N days. Phase-2 ladder; MVP = templates only, recurrence marked TODO in the job loop.

### 3. Bulk member import & self-onboarding
- Admin uploads CSV (name, email, role, grade, payoutMethod, payoutPhone, department, managerEmail, passportCountry, passportExpiry) → validated preview (duplicates, role whitelist, currency) → batch insert users + department auto-create.
- CSV columns documented in a template download; create invite tokens (existing `AuthToken` purpose `INVITE`) for each new user.
- Track import errors in `/audit` (`BULK_IMPORT`) and return them to the UI for correction.
- Route: `POST /api/users/import` (admin only) using existing upload service.

### 4. Custom roles & permissions
- Extend the fixed `Role` enum: introduce `Permission` strings (e.g. `trips.read`, `trips.approve`, `expense.report.manage`, `user.manage`, `policy.edit`, `payments.execute`, `audit.read`, `settings.read`, `team.manage`).
- Keep the four seeded roles mapped to permission sets in `prisma/seed.ts` (backwards compatible) so no code breaks; add `CustomRole` model: `orgId, name, permissions String (CSV)`; `User.customRoleId String?`.
- Enforcement: `requirePermission(perm: Permission)` helper in `src/lib/session.ts`, replacing ad-hoc role arrays in actions/services; default maps role→permissions.
- UI: `/settings/roles` page to create custom roles and assign members.

### 5. Sub-organisations & consolidated reporting (phase-2 stub)
- Do **not** build a full multi-tenanted tree in this pass. Instead: `Organization.parentId String?` + `consolidate Boolean`; dashboard and CSV exports accept `includeSubOrgs` flag that aggregates child org rows by `orgId IN (...)`.
- Guardrail: document that true tenant isolation/row-level security across subsidiaries belongs to the Postgres + SSO hardening milestone; ensure the parentId aggregation never crosses `orgId` scoping boundary (only read-scope).

## Data model (Prisma)

```prisma
model TripTemplate {
  id                String  @id @default(cuid())
  orgId             String
  org               Organization @relation(...)
  name              String
  purpose           String
  originCity        String
  originCountry     String
  destinationCity   String
  destinationCountry String
  destinationTier   Int     @default(2)
  estFlightCost     Float   @default(0)
  estHotelCost      Float   @default(0)
  estGroundCost     Float   @default(0)
  currency          String
  creatorId         String
  createdAt         DateTime @default(now())
  updatedAt         DateTime @default(now()) @updatedAt
}

model CustomRole {
  id          String @id @default(cuid())
  orgId       String
  org         Organization @relation(...)
  name        String
  permissions String // CSV grants
  @@unique([orgId, name])
}
// TravelPolicy: + managerApprovalRequired Boolean @default(false)
// User: + customRoleId String?
// Organization: + parentId String?
```

## Files

- Services/actions: `src/lib/services/routing.ts` (manager-chain resolution), `src/lib/services/templates.ts`, `src/lib/actions/import.ts`, `src/lib/session.ts` permission helper, `src/lib/services/roles.ts`
- Pages: `/settings/roles`, template manager (sections on Policy page or `/settings`), import page on Team page
- Jobs: extend `src/lib/services/jobs.ts` with template-recurrence stub (no-op w/ TODO)
- API: `GET|POST /api/trips/templates`, `POST /api/users/import`, `GET|PUT /api/roles`
- Tests: `tests/routing.test.ts`, `tests/permissions.test.ts`, `tests/import.test.ts` (CSV parsing, duplicate handling)

## Acceptance criteria

- [ ] Manager-first routing resolves and displays approval path; fallback to org approver set documented
- [ ] Template "start trip" prefills request and creates a trip on submit; recurrence job safe no-op
- [ ] CSV import creates users + invitations, reports per-row errors, writes BULK_IMPORT audit entry
- [ ] Permission helper enforced: no new action uses raw role arrays without going through it; seeds map roles→permissions
- [ ] Custom roles assignable and enforced across web + API
- [ ] Org tree aggregation only read-scoped; never leaks `orgId` boundary
- [ ] `npm run build` passes; tests green

## Out of scope

True RLS multi-tenancy across subsidiaries, HRIS (Workday/SAP) import, SSO/SCIM provisioning, org-level approval delegation matrix.