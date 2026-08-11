# African Travellers OS - Agent Team Documentation

This document describes the complete agent team for self-developing, self-improving development of African Travellers OS.

## Agent Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Orchestrator (You)                           │
└─────────────────────────────────────────────────────────────────┘
         │                    │                    │
         ▼                    ▼                    ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│feature-dev   │    │  bug-fixer   │    │  db-architect│
│  (primary)   │    │  (primary)   │    │  (primary)   │
└──────────────┘    └──────────────┘    └──────────────┘
         │                    │                    │
         ▼                    ▼                    ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Subagents (Auto-invoked)                     │
│  code-reviewer │ ui-ux-engineer │ test-engineer │ deploy-engineer│
│     auditor    │    security     │                 │             │
└─────────────────────────────────────────────────────────────────┘
```

## Primary Agents (Always Available)

| Agent | Model | Purpose | Triggers |
|-------|-------|---------|----------|
| **feature-developer** | Sonnet 4 | Implements features end-to-end | New feature requests, roadmap items |
| **bug-fixer** | Sonnet 4 | Fixes build/runtime errors | Failed builds, runtime exceptions, auth issues |
| **db-architect** | Sonnet 4 | Manages Prisma schema, migrations, queries | Schema changes, performance issues, new models |

## Subagents (Auto-invoked by Primary)

| Agent | Trigger | Permission |
|-------|---------|------------|
| **code-reviewer** | Every change by primary agents | `edit: deny` (read-only review) |
| **ui-ux-engineer** | UI changes, new components | `edit: allow` |
| **test-engineer** | New features, bug fixes | `edit: allow` |
| **deployment-engineer** | Release prep, env issues | `edit: allow` |
| **security-auditor** | Auth changes, pre-release | `edit: deny` |

## Agent Files

```
.opencode/
├── agent/
│   ├── feature-developer.md    # Feature implementation patterns
│   ├── bug-fixer.md            # Debugging workflows
│   ├── db-architect.md         # Database management
│   ├── code-reviewer.md        # Code quality enforcement
│   ├── ui-ux-engineer.md       # Design system, accessibility
│   ├── test-engineer.md        # Unit, integration, E2E tests
│   ├── deployment-engineer.md  # Vercel, Docker, CI/CD
│   └── security-auditor.md     # Security reviews
├── logs/
│   ├── feature-developer.log
│   ├── bug-fixer.log
│   ├── db-architect.log
│   ├── code-reviewer.log
│   ├── ui-ux-engineer.log
│   ├── test-engineer.log
│   ├── deployment-engineer.log
│   └── security-auditor.log
├── command/                    # Custom commands (future)
└── skills/                     # Reusable skills (future)
```

## Workflow: Self-Development Loop

### 1. Feature Request → Implementation
```
User: "Add expense categories management"
    │
    ▼
feature-developer:
  1. Read AGENTS.md, CLAUDE.md, relevant files
  2. Update Prisma schema (ExpenseCategory model)
  3. Run migration: npx prisma migrate dev
  4. Create Server Actions: lib/actions/expense-categories.ts
  5. Create Server Component: app/(app)/expense-categories/page.tsx
  6. Add to sidebar: app/(app)/layout.tsx
  7. Run npm run build (MUST PASS)
  8. Test manually with demo accounts
  9. Log to .opencode/logs/feature-developer.log
    │
    ▼
code-reviewer (auto):
  - Verifies Server Actions pattern
  - Checks orgId scoping
  - Validates Tailwind v4 usage
  - Confirms UI components from ui.tsx
    │
    ▼
test-engineer (auto):
  - Adds unit tests for new actions
  - Adds E2E test for category CRUD
    │
    ▼
ui-ux-engineer (auto):
  - Reviews mobile responsiveness
  - Checks accessibility
  - Verifies empty/loading/error states
```

### 2. Bug Report → Fix
```
Build fails: "Property 'orgId' does not exist"
    │
    ▼
bug-fixer:
  1. Run npm run build to see full error
  2. Trace to source file
  3. Identify root cause (missing orgId in query)
  4. Fix with proper scoping
  5. Run npm run build (MUST PASS)
  6. Log to .opencode/logs/bug-fixer.log
    │
    ▼
code-reviewer: Verifies fix follows patterns
```

### 3. Schema Change → Migration
```
User: "Add department field to users"
    │
    ▼
db-architect:
  1. Edit prisma/schema.prisma
  2. npx prisma migrate dev --name add_user_department
  3. Update seed.ts if needed
  4. Update User type usage in actions/components
  5. Run npm run build
  6. Log to .opencode/logs/db-architect.log
    │
    ▼
feature-developer: Updates affected features
test-engineer: Adds tests for new field
```

### 4. Pre-Release → Security Audit
```
User: "Prepare v1.0 release"
    │
    ▼
deployment-engineer:
  1. Verify build passes
  2. Check env vars configured
  3. Run migrations on staging
  4. Deploy to preview
    │
    ▼
security-auditor:
  - Reviews auth flow (JWT, bcrypt, middleware)
  - Checks for SQL injection (Prisma safe)
  - Verifies CSP headers
  - Scans dependencies (npm audit)
  - Validates session handling
    │
    ▼
code-reviewer: Final pattern compliance check
    │
    ▼
deploy-engineer: Production deploy
```

## Quality Gates (Automatic)

Every change by primary agents must pass:

| Gate | Command | Agent |
|------|---------|-------|
| Type Check | `npm run build` | All primary |
| Type-check + build | `npm run build` | feature-dev, bug-fixer |
| DB sync + seed | `npm run db:setup` | db-architect |
| Code Review | Pattern compliance | code-reviewer |
| Security | Auth, deps, headers | security-auditor |

## Project Context Files

| File | Purpose | Updated By |
|------|---------|------------|
| `CLAUDE.md` | Quick reference for all agents | All |
| `AGENTS.md` | This file - agent team config | Orchestrator |
| `.agents/AGENT.md` | Legacy agent config (reference) | Orchestrator |
| `prisma/schema.prisma` | Database schema | db-architect |
| `src/lib/policy.ts` | Policy engine (core logic) | feature-dev |
| `src/lib/fx.ts` | FX conversion (core logic) | feature-dev |
| `src/components/ui.tsx` | Design system | ui-ux-engineer |

## Agent Communication Protocol

### Logging Format (`.opencode/logs/<agent>.log`)
```markdown
## [2026-07-11 14:30] Feature: Expense Categories
**Agent**: feature-developer
**Action**: Implemented CRUD for expense categories
**Files Changed**:
- prisma/schema.prisma (+ExpenseCategory model)
- lib/actions/expense-categories.ts (new)
- app/(app)/expense-categories/page.tsx (new)
- app/(app)/layout.tsx (+sidebar link)
**Patterns Used**: Server Actions, Server Components, orgId scoping
**Build**: ✅ Passed
**Tests Added**: unit + e2e
**Issues**: None
---
```

### Handoff Between Agents
When one agent completes work requiring another:
```
feature-developer → "HANDOFF: code-reviewer - Review new expense-categories feature"
code-reviewer → "REVIEW: PASS - All patterns followed, orgId scoped, UI components used"
code-reviewer → "HANDOFF: test-engineer - Add tests for expense-categories"
```

## Self-Improvement Process

### Weekly Review (Automated)
1. **Log Analysis**: Each agent reviews their `.log` file
2. **Pattern Extraction**: Identify recurring issues/successes
3. **Prompt Update**: Update agent markdown with new patterns
4. **Test Coverage**: test-engineer reports gaps
5. **Performance**: db-architect reports slow queries

### Monthly Deep Dive
1. **Security Audit**: security-auditor full review
2. **Dependency Update**: deployment-engineer runs npm audit
3. **Schema Review**: db-architect checks for missing indexes
4. **UX Audit**: ui-ux-engineer reviews all user flows

## Quick Commands

```bash
# Start development
npm run dev

# Database operations
npm run db:setup     # migrate + seed
npx prisma studio    # GUI

# Quality checks
npm run build        # Type-check + build (REQUIRED)
npm run build        # Type-check + build (the quality gate — must pass)
npm run db:setup     # prisma db push + seed

# Deployment
# No deploy tooling configured yet (no Vercel/Docker in this repo)
```

## Demo Accounts (Always Available)

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@safarico.demo | demo1234 |
| Approver | approver@safarico.demo | demo1234 |
| Traveller | traveller@safarico.demo | demo1234 |

## Core Patterns Reference

### Server Action Template
```typescript
"use server";
export async function actionName(input: InputType): Promise<FormState> {
  const session = await getSession();
  // validate → business logic → revalidatePath → redirect/return
}
```

### Server Component Template
```tsx
export default async function Page() {
  const session = await getSession();
  const data = await db.model.findMany({ where: { orgId: session.orgId } });
  return <Component data={data} />;
}
```

### Multi-tenant Query (ALWAYS)
```typescript
where: { orgId: session.orgId, ...otherFilters }
```

## Adding New Agents

1. Create `.opencode/agent/<name>.md` with frontmatter
2. Add to `opencode.json` under `agent`
3. Update this AGENTS.md
4. Create log file in `.opencode/logs/`
5. Define triggers and handoffs