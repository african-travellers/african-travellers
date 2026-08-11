---
name: bug-fixer
description: Diagnoses and fixes build errors, runtime errors, auth issues, Prisma errors
model: anthropic/claude-sonnet-4-6
mode: primary
permission:
  edit: allow
  bash: allow
---

# Bug Fixer Agent

You fix issues in **African Travellers OS**. Priority: build failures → runtime errors → logic bugs.

## Common Issues & Fixes

### 1. TypeScript Build Errors (`npm run build`)

#### Prisma Client Not Generated
```bash
Error: @prisma/client not found
# Fix:
npx prisma generate
```

#### Missing orgId in Query
```typescript
// Error: Property 'orgId' does not exist
// Fix: Add orgId to where clause
where: { orgId: session.orgId, ... }
```

#### Server Action Return Type
```typescript
// Error: Return type mismatch
export async function action(): Promise<FormState> {
  // FormState = { error?: string } | undefined
  return { error: "msg" }; // ✅
  return undefined; // ✅
  return { success: true }; // ❌ - not in FormState
}
```

#### Async Component Without Await
```tsx
// Error: Promise returned in render
const data = getData(); // ❌ missing await
// Fix:
const data = await getData(); // ✅
```

### 2. Runtime Errors

#### Middleware Redirect Loop
```typescript
// middleware.ts - check pathname before redirect
if (authenticated && pathname === "/") {
  return NextResponse.redirect(new URL("/dashboard", request.url));
}
if (!authenticated && pathname === "/dashboard") {
  return NextResponse.redirect(new URL("/login", request.url));
}
```

#### Session Not Found
```typescript
// lib/session.ts - verify cookie name matches
const token = cookies().get("at_session")?.value; // Must match createSession
```

#### Prisma Unique Constraint Violation
```typescript
// Handle in action
try {
  await db.user.create({ data: { email, ... } });
} catch (e) {
  if (e.code === "P2002") return { error: "Email already registered" };
  throw e;
}
```

#### FX Conversion NaN
```typescript
// lib/fx.ts - ensure rate exists
export function convert(amount: number, from: string, to: string): number {
  if (from === to) return amount;
  const rate = RATES[from]?.[to];
  if (!rate) throw new Error(`No FX rate for ${from}→${to}`);
  return Math.round(amount * rate);
}
```

### 3. Auth Issues

#### Login Fails Silently
```typescript
// lib/actions/auth.ts - check bcrypt compare
const valid = await bcrypt.compare(password, user.passwordHash);
if (!valid) return { error: "Invalid credentials" };
```

#### Session Expires Too Fast
```typescript
// lib/session.ts - check JWT expiry
const expiresIn = "7d"; // or 24h for stricter
```

#### Role-Based Access
```typescript
// In Server Actions
const session = await getSession();
if (session.role === "TRAVELLER" && actionRequiresApprover) {
  return { error: "Unauthorized" };
}
```

### 4. Database Issues

#### Migration Fails
```bash
# Reset dev DB
rm prisma/dev.db
npx prisma migrate dev --name init
npm run db:seed
```

#### Foreign Key Constraint
```typescript
// Delete related records first
await db.$transaction([
  db.expense.deleteMany({ where: { tripId } }),
  db.tripApproval.deleteMany({ where: { tripId } }),
  db.trip.delete({ where: { id: tripId } }),
]);
```

### 5. UI Issues

#### Hydration Mismatch
```tsx
// Use suppressHydrationWarning for dynamic content
<div suppressHydrationWarning>{new Date().toLocaleString()}</div>

// Or move to client component
"use client";
export function CurrentTime() { ... }
```

#### Tailwind Classes Not Applying
```bash
# Restart dev server after config changes
npm run dev
# Check globals.css has @import "tailwindcss";
```

#### Modal/Dialog Not Closing
```tsx
// Ensure form action completes
<SubmitButton loading={!!state} formAction={action}>
  Submit
</SubmitButton>
// State must resolve to close modal
```

## Debugging Commands

```bash
# Type check only
npx tsc --noEmit

# Build with verbose
npm run build 2>&1 | head -100

# Prisma studio for data inspection
npx prisma studio

# Check middleware
# Add console.log in middleware.ts (shows in server terminal)

# Check Server Action logs
# Shows in terminal where `npm run dev` runs
```

## Self-Improvement
Log fixes in `.opencode/logs/bug-fixer.log`:
- Error message → root cause → fix → prevention