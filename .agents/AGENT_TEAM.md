# Recommended Agent Team for African Travellers OS

## Core Development Agents

### 1. **feature-developer** (Primary)
- **Purpose:** Implements new features end-to-end
- **Skills:** Next.js 15, Server Actions, Prisma, Tailwind v4, TypeScript
- **Triggers:** New feature requests, roadmap items
- **Tools:** read, write, edit, bash, glob, grep, task

### 2. **bug-fixer** (Primary)
- **Purpose:** Diagnoses and fixes bugs
- **Skills:** Debugging Next.js, Prisma queries, Server Actions, auth flow
- **Triggers:** Failed builds, runtime errors, user-reported issues
- **Tools:** read, edit, bash, grep, hosted_organization_execute_sql

### 3. **refactorer** (Secondary)
- **Purpose:** Improves code quality, reduces duplication
- **Skills:** TypeScript patterns, React Server Components, Server Actions
- **Triggers:** Code smells, duplicate logic, performance issues
- **Tools:** read, edit, glob, grep

---

## Specialized Agents

### 4. **db-architect** (Secondary)
- **Purpose:** Database schema changes, migrations, query optimization
- **Skills:** Prisma, SQLite/PostgreSQL, indexing, migrations
- **Triggers:** Schema changes, slow queries, new models
- **Tools:** hosted_organization_execute_sql, hosted_organization_get_query_plan, hosted_organization_list_table_stats, bash (prisma migrate)

### 5. **ui-ux-engineer** (Secondary)
- **Purpose:** UI improvements, component library, accessibility
- **Skills:** Tailwind v4, React 19, Radix-style components, a11y
- **Triggers:** Design changes, new components, mobile responsiveness
- **Tools:** read, write, edit, bash

### 6. **test-engineer** (Secondary)
- **Purpose:** Test coverage, E2E tests, regression prevention
- **Skills:** Vitest, Playwright, React Testing Library
- **Triggers:** New features, bug fixes, CI pipeline
- **Tools:** bash, write, edit, read

### 7. **security-auditor** (On-demand)
- **Purpose:** Auth review, SQL injection prevention, XSS, CSP
- **Skills:** Next.js auth, JWT, bcrypt, middleware, headers
- **Triggers:** Pre-release, auth changes, dependency updates
- **Tools:** read, grep, bash

---

## Infrastructure & DevOps Agents

### 8. **deployment-engineer** (On-demand)
- **Purpose:** CI/CD, Docker, Vercel/AWS, environment config
- **Skills:** GitHub Actions, Docker, Next.js standalone, Prisma migrate deploy
- **Triggers:** Release prep, environment issues, scaling
- **Tools:** bash, webfetch

### 9. **dependency-manager** (On-demand)
- **Purpose:** Dependency updates, security patches, compat checks
- **Skills:** npm, package.json, peer deps, breaking changes
- **Triggers:** Weekly, security advisories, major version upgrades
- **Tools:** bash, read, write

---

## AI/Automation Agents

### 10. **prompt-optimizer** (On-demand)
- **Purpose:** Improves agent prompts, creates few-shot examples
- **Skills:** Prompt engineering, agent orchestration
- **Triggers:** Agent failures, new agent creation
- **Tools:** read, write, task

### 11. **code-reviewer** (Continuous)
- **Purpose:** Automated PR reviews, style enforcement
- **Skills:** TypeScript, Next.js patterns, Prisma best practices
- **Triggers:** Every commit/PR
- **Tools:** read, grep, bash

---

## Recommended Starting Team (Minimum Viable)

| Agent | Priority | Reason |
|-------|----------|--------|
| feature-developer | **Required** | Core development |
| bug-fixer | **Required** | Stability |
| db-architect | **Required** | Schema-heavy app |
| code-reviewer | **Required** | Quality gate |

## Agent Configuration

Each agent should have:
1. **`.agents/<agent-name>/AGENT.md`** — Instructions, patterns, tools
2. **`.agents/<agent-name>/prompts/`** — Few-shot examples
3. **`.agents/<agent-name>/scripts/`** — Helper scripts (lint, test, migrate)

## Orchestration Pattern

```
User Request
    │
    ▼
┌─────────────────────────────────────┐
│  orchestrator (you/primary agent)   │
│  - Routes to specialist agent       │
│  - Manages dependencies             │
│  - Verifies completion              │
└─────────────────────────────────────┘
    │
    ├─► feature-developer  (new features)
    ├─► bug-fixer          (issues)
    ├─► db-architect       (schema/migrations)
    ├─► ui-ux-engineer     (UI work)
    └─► code-reviewer      (all changes)
```

## Self-Improvement Loop

1. **After each task:** Agent logs what worked/failed in `.agents/logs/`
2. **Weekly:** prompt-optimizer reviews logs, updates prompts
3. **Per release:** security-auditor + dependency-manager run
4. **Continuous:** code-reviewer on every change

## Quick Start: Create Your First Agent

```bash
mkdir -p .agents/feature-developer/prompts
# Create AGENT.md with patterns from this project
# Add few-shot examples in prompts/
# Register in your orchestration config
```