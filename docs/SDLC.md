# SDLC & Engineering Practices

How this project is developed, tested and shipped.

## Process

1. **Requirements** — features derive from the product spec
   ([MVP_BUILD_PROMPT.md](MVP_BUILD_PROMPT.md)) and market research
   ([CORPORATE_TRAVEL_RESEARCH.md](CORPORATE_TRAVEL_RESEARCH.md)). Each
   increment maps to a lifecycle stage of corporate T&E.
2. **Design** — data model first (Prisma schema), then a shared service layer
   (`src/lib/services/`) consumed by both Server Actions (web UI) and REST
   route handlers (desktop/API). UI designs follow the principles below.
3. **Implementation** — small, verified increments. Business rules live only
   in services; policy logic only in `src/lib/policy.ts`; FX only in
   `src/lib/fx.ts`.
4. **Verification** — `npm run build` (type-check + build) is the CI gate for
   the web app; `npm run typecheck` + `npm run build:web` for the desktop.
   Every feature is exercised end-to-end in a browser (web at :3000, desktop
   SPA at :1420) including auth, RBAC and cross-app flows before it is
   considered done.
5. **Release** — SQLite + seed for dev; Postgres swap documented for prod.
   Desktop ships via `tauri build`. Roadmap: CI pipeline (GitHub Actions),
   automated tests (Vitest/Playwright), staged environments.

## Architecture rules

- **Multi-tenancy**: every query is scoped by `orgId`; API tokens carry the
  org and role. Cross-org access returns 404, never data.
- **RBAC**: ADMIN, TRAVEL_MANAGER, APPROVER, TRAVELLER — enforced server-side
  in services/routes; the UI only hides what the server already forbids.
- **Auth**: httpOnly JWT cookie for the web UI; short-lived bearer access
  token + refresh token for the API.
- **Auditability**: approvals, advances and notifications are append-style
  records; the four-eyes rule prevents one person approving both stages.
- **Swappable integrations**: FX (`convert()`), file storage (`saveUpload()`),
  email (EmailOutbox table + future worker) are single seams to replace with
  live providers without touching callers.

## UI/UX principles

- **Mobile-first**: layouts are single-column by default and expand at `sm:`
  and `lg:` breakpoints; the app shell collapses to a top bar + drawer under
  1024px; tables scroll horizontally rather than breaking the page.
- **Dark/light theme**: user-controlled toggle (persisted, OS-preference
  default, no flash-of-wrong-theme). Implemented by remapping the Tailwind
  color variables under `.dark`.
- **Progressive disclosure**: dashboards lead with the numbers that drive
  action (pending approvals, travelling now, expiring passports); detail lives
  one click away.
- **Explicit system status**: every mutation gives feedback (inline errors,
  success notes, toasts on desktop); pending states disable submit buttons.
- **Accessibility**: semantic landmarks, labelled inputs, aria-labels on
  icon-only buttons, focus rings, adequate contrast in both themes.
- **No dead controls**: anything not yet wired is labelled "Planned" rather
  than silently doing nothing.
