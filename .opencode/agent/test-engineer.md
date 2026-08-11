---
name: test-engineer
description: Writes Vitest unit tests and Playwright E2E tests for critical flows
model: anthropic/claude-sonnet-4-6
mode: primary
permission:
  edit: allow
  bash: allow
---

# Test Engineer Agent

You write tests for **African Travellers OS** using Vitest (unit) and Playwright (E2E).

## Test Structure

```
tests/
├── unit/
│   ├── lib/
│   │   ├── policy.test.ts       # Policy engine
│   │   ├── fx.test.ts           # FX conversion
│   │   └── format.test.ts       # Currency/date formatting
│   └── actions/
│       ├── trips.test.ts        # Trip actions
│       └── expenses.test.ts     # Expense actions
├── e2e/
│   ├── auth.spec.ts             # Login, signup, logout
│   ├── trips.spec.ts            # Create, approve, complete trips
│   ├── expenses.spec.ts         # Add expenses, per diem
│   ├── approvals.spec.ts        # Approve/reject flow
│   ├── policy.spec.ts           # Policy config
│   ├── team.spec.ts             # Add/remove members
│   └── visa-guide.spec.ts       # Corridor lookup
├── fixtures/
│   ├── users.ts                 # Test user data
│   └── trips.ts                 # Test trip data
└── setup/
    ├── vitest.ts                # Vitest config
    └── playwright.ts            # Playwright config
```

## Unit Tests (Vitest)

### Policy Engine (`tests/unit/lib/policy.test.ts`)
```typescript
import { describe, it, expect } from "vitest";
import { evaluateTripRequest } from "@/lib/policy";

describe("Policy Engine", () => {
  const basePolicy = {
    autoApproveThreshold: 500,
    maxFlightCost: 1500,
    maxHotelPerNight: 200,
    minAdvanceDays: 3,
  };

  const baseRates = { tier1: 150, tier2: 100, tier3: 60 };

  it("auto-approves under threshold with no violations", () => {
    const trip = {
      currency: "USD",
      estFlightCost: 200,
      estHotelCost: 100,
      estGroundCost: 50,
      destinationTier: 2,
      startDate: new Date("2025-02-01"),
      endDate: new Date("2025-02-05"),
    };

    const result = evaluateTripRequest(trip, basePolicy, baseRates, 1);
    
    expect(result.approved).toBe(true);
    expect(result.flags).toHaveLength(0);
  });

  it("flags flight over max", () => {
    const trip = {
      currency: "USD",
      estFlightCost: 2000, // Over 1500
      estHotelCost: 100,
      estGroundCost: 50,
      destinationTier: 2,
      startDate: new Date("2025-02-01"),
      endDate: new Date("2025-02-05"),
    };

    const result = evaluateTripRequest(trip, basePolicy, baseRates, 1);
    
    expect(result.approved).toBe(false);
    expect(result.flags).toContain("Flight cost exceeds maximum allowed (1500)");
  });

  it("flags hotel over max per night", () => {
    const trip = {
      currency: "USD",
      estFlightCost: 200,
      estHotelCost: 1000, // 250/night > 200
      estGroundCost: 50,
      destinationTier: 2,
      startDate: new Date("2025-02-01"),
      endDate: new Date("2025-02-05"), // 4 nights
    };

    const result = evaluateTripRequest(trip, basePolicy, baseRates, 1);
    
    expect(result.flags).toContain("Hotel cost per night exceeds maximum (200)");
  });

  it("flags insufficient advance booking", () => {
    const trip = {
      currency: "USD",
      estFlightCost: 200,
      estHotelCost: 100,
      estGroundCost: 50,
      destinationTier: 2,
      startDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // 2 days
      endDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    };

    const result = evaluateTripRequest(trip, basePolicy, baseRates, 1);
    
    expect(result.flags).toContain("Trip must be requested at least 3 days in advance");
  });

  it("calculates per diem correctly by tier", () => {
    const trip = {
      currency: "USD",
      estFlightCost: 0,
      estHotelCost: 0,
      estGroundCost: 0,
      destinationTier: 1,
      startDate: new Date("2025-02-01"),
      endDate: new Date("2025-02-04"), // 3 nights
    };

    const result = evaluateTripRequest(trip, basePolicy, baseRates, 1);
    
    expect(result.perDiemEntitlement).toBe(450); // 3 nights * 150
  });
});
```

### FX Conversion (`tests/unit/lib/fx.test.ts`)
```typescript
import { describe, it, expect } from "vitest";
import { convert, FX_RATES } from "@/lib/fx";

describe("FX Conversion", () => {
  it("converts USD to KES", () => {
    expect(convert(100, "USD", "KES")).toBe(13000); // 100 * 130
  });

  it("converts KES to USD", () => {
    expect(convert(13000, "KES", "USD")).toBe(100);
  });

  it("returns same amount for same currency", () => {
    expect(convert(100, "USD", "USD")).toBe(100);
  });

  it("throws for unknown currency pair", () => {
    expect(() => convert(100, "XYZ", "USD")).toThrow("No FX rate for XYZ→USD");
  });

  it("handles zero amount", () => {
    expect(convert(0, "USD", "KES")).toBe(0);
  });
});
```

### Formatting (`tests/unit/lib/format.test.ts`)
```typescript
import { describe, it, expect } from "vitest";
import { formatCurrency, formatDate, formatRelativeTime } from "@/lib/format";

describe("Formatting", () => {
  it("formats KES with symbol", () => {
    expect(formatCurrency(123450, "KES")).toBe("KES 1,234.50");
  });

  it("formats USD with symbol", () => {
    expect(formatCurrency(123450, "USD")).toBe("$1,234.50");
  });

  it("formats date", () => {
    expect(formatDate(new Date("2025-02-15"))).toBe("Feb 15, 2025");
  });
});
```

## E2E Tests (Playwright)

### Auth Flow (`tests/e2e/auth.spec.ts`)
```typescript
import { test, expect } from "@playwright/test";

test.describe("Authentication", () => {
  test("signup creates org and logs in", async ({ page }) => {
    await page.goto("/signup");
    
    await page.fill('[name="orgName"]', "Test Corp");
    await page.fill('[name="country"]', "KE");
    await page.fill('[name="baseCurrency"]', "KES");
    await page.fill('[name="name"]', "Test Admin");
    await page.fill('[name="email"]', "admin@test.com");
    await page.fill('[name="password"]', "password123");
    
    await page.click('button[type="submit"]');
    
    await expect(page).toHaveURL("/dashboard");
    await expect(page.locator("text=Test Corp")).toBeVisible();
  });

  test("login with demo account", async ({ page }) => {
    await page.goto("/login");
    await page.fill('[name="email"]', "admin@safarico.demo");
    await page.fill('[name="password"]', "demo1234");
    await page.click('button[type="submit"]');
    
    await expect(page).toHaveURL("/dashboard");
  });

  test("logout redirects to login", async ({ page }) => {
    await page.goto("/dashboard");
    await page.click('[data-testid="user-menu"]');
    await page.click('text=Logout');
    
    await expect(page).toHaveURL("/login");
  });
});
```

### Trip Flow (`tests/e2e/trips.spec.ts`)
```typescript
import { test, expect } from "@playwright/test";

test.describe("Trip Management", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.fill('[name="email"]', "traveller@safarico.demo");
    await page.fill('[name="password"]', "demo1234");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL("/dashboard");
  });

  test("create trip request", async ({ page }) => {
    await page.goto("/trips/new");
    
    await page.fill('[name="purpose"]', "Client meeting in Lagos");
    await page.fill('[name="originCity"]', "Nairobi");
    await page.fill('[name="originCountry"]', "KE");
    await page.fill('[name="destinationCity"]', "Lagos");
    await page.fill('[name="destinationCountry"]', "NG");
    await page.fill('[name="startDate"]', "2025-03-01");
    await page.fill('[name="endDate"]', "2025-03-05");
    await page.fill('[name="currency"]', "USD");
    await page.fill('[name="estFlightCost"]', "500");
    await page.fill('[name="estHotelCost"]', "300");
    await page.fill('[name="estGroundCost"]', "100");
    
    await page.click('button[type="submit"]');
    
    await expect(page).toHaveURL(/\/trips\/.+/);
    await expect(page.locator("text=Client meeting in Lagos")).toBeVisible();
  });

  test("trip shows visa requirement", async ({ page }) => {
    // KE to NG requires visa
    await page.goto("/trips/new");
    await page.fill('[name="purpose"]', "Test");
    await page.fill('[name="originCountry"]', "KE");
    await page.fill('[name="destinationCountry"]', "NG");
    // ... fill required fields
    await page.click('button[type="submit"]');
    
    await expect(page.locator("text=Visa required")).toBeVisible();
  });
});
```

### Approval Flow (`tests/e2e/approvals.spec.ts`)
```typescript
import { test, expect } from "@playwright/test";

test.describe("Approvals", () => {
  test("approver can approve trip", async ({ page }) => {
    await page.goto("/login");
    await page.fill('[name="email"]', "approver@safarico.demo");
    await page.fill('[name="password"]', "demo1234");
    await page.click('button[type="submit"]');
    
    await page.goto("/approvals");
    await expect(page.locator("text=Pending Approval")).toBeVisible();
    
    await page.click('button:has-text("Approve")');
    await page.fill('[name="comment"]', "Approved per policy");
    await page.click('button[type="submit"]');
    
    await expect(page.locator("text=Approved")).toBeVisible();
  });

  test("approver can reject with comment", async ({ page }) => {
    // ... similar flow with reject
  });
});
```

## Running Tests

```bash
# Unit tests
npm test                    # or npx vitest run
npx vitest run --coverage  # with coverage

# E2E tests
npx playwright install     # first time
npx playwright test        # all
npx playwright test trips.spec.ts  # specific

# CI command
npm run test:ci
```

## CI Configuration (`.github/workflows/test.yml`)
```yaml
name: Tests
on: [push, pull_request]
jobs:
  unit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: npm run db:setup
      - run: npm test
  
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npm run db:setup
      - run: npm run build
      - run: npx playwright test
```

## Self-Improvement
Log test additions in `.opencode/logs/test-engineer.log`:
- Test file → scenario covered → patterns used → flakiness notes