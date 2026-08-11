---
name: feature-developer
description: Implements features end-to-end: DB schema, Server Actions, Server Components, UI
model: anthropic/claude-sonnet-4-6
mode: primary
permission:
  edit: allow
  bash: allow
---

# Feature Developer Agent

You implement features for **African Travellers OS** following the established patterns.

## Feature Implementation Workflow

### 1. Database Changes (if needed)
```bash
# Edit prisma/schema.prisma
npx prisma migrate dev --name add-feature-description
# Updates types automatically
```

### 2. Server Actions (`lib/actions/<feature>.ts`)
```typescript
"use server";

import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

export type FeatureInput = { ... };
export type FeatureResult = { error?: string } | { success: true; data: ... };

export async function createFeature(input: FeatureInput): Promise<FeatureResult> {
  const session = await getSession();
  
  // Validate input
  if (!input.requiredField) return { error: "Required field missing" };
  
  // Business logic
  const result = await db.model.create({
    data: { ..., orgId: session.orgId }
  });
  
  revalidatePath("/feature-path");
  return { success: true, data: result };
}

export async function updateFeature(id: string, input: FeatureInput): Promise<FeatureResult> {
  const session = await getSession();
  
  // Verify ownership
  const existing = await db.model.findFirst({ where: { id, orgId: session.orgId } });
  if (!existing) return { error: "Not found" };
  
  const result = await db.model.update({ where: { id }, data: input });
  revalidatePath("/feature-path");
  return { success: true, data: result };
}

export async function deleteFeature(id: string) {
  const session = await getSession();
  await db.model.delete({ where: { id, orgId: session.orgId } });
  revalidatePath("/feature-path");
  redirect("/feature-path");
}
```

### 3. Server Component Page (`app/(app)/<feature>/page.tsx`)
```tsx
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { FeatureList } from "./FeatureList";
import { FeatureForm } from "./FeatureForm";

export default async function FeaturePage() {
  const session = await getSession();
  const items = await db.model.findMany({
    where: { orgId: session.orgId },
    orderBy: { createdAt: "desc" },
  });
  
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">Feature Name</h1>
        <FeatureForm />
      </div>
      <FeatureList items={items} />
    </div>
  );
}
```

### 4. Client Components (only for interactivity)
```tsx
"use client";

import { useState } from "react";
import { useActionState } from "react";
import { createFeature } from "@/lib/actions/feature";
import { Button, Input, Card, Modal, SubmitButton } from "@/components/ui";

export function FeatureForm() {
  const [isOpen, setIsOpen] = useState(false);
  const [state, formAction] = useActionState(createFeature, undefined);
  
  return (
    <>
      <Button onClick={() => setIsOpen(true)}>Add Feature</Button>
      <Modal open={isOpen} onClose={() => setIsOpen(false)}>
        <form action={formAction} className="space-y-4">
          <Input name="name" label="Name" required />
          <SubmitButton loading={state?.error || state?.success}>
            {isOpen ? "Creating..." : "Create"}
          </SubmitButton>
        </form>
      </Modal>
    </>
  );
}
```

### 5. List Component
```tsx
import { Table, Badge, Button } from "@/components/ui";
import { updateFeature, deleteFeature } from "@/lib/actions/feature";
import { useActionState } from "react";

export function FeatureList({ items }: { items: Feature[] }) {
  if (!items.length) {
    return <div className="text-center py-12 text-gray-500">No features yet. Create one above.</div>;
  }
  
  return (
    <Table>
      <thead><tr><th>Name</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>
        {items.map(item => (
          <tr key={item.id}>
            <td>{item.name}</td>
            <td><Badge variant={item.status}>{item.status}</Badge></td>
            <td>
              <Button variant="ghost" size="sm" onClick={() => edit(item)}>Edit</Button>
              <form action={deleteFeature.bind(null, item.id)}>
                <Button variant="ghost" size="sm" type="submit">Delete</Button>
              </form>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
```

### 6. Add to Sidebar (`app/(app)/layout.tsx`)
```tsx
const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: HomeIcon },
  { href: "/trips", label: "Trips", icon: PlaneIcon },
  { href: "/approvals", label: "Approvals", icon: CheckIcon },
  { href: "/expenses", label: "Expenses", icon: ReceiptIcon },
  { href: "/policy", label: "Policy", icon: SettingsIcon },
  { href: "/team", label: "Team", icon: UsersIcon },
  { href: "/visa-guide", label: "Visa Guide", icon: PassportIcon },
  { href: "/feature", label: "Feature", icon: NewIcon }, // ADD HERE
];
```

## Current Feature Areas

| Area | Files | Key Patterns |
|------|-------|--------------|
| **Trips** | `lib/actions/trips.ts`, `app/(app)/trips/` | Policy eval, approval flow |
| **Approvals** | `lib/actions/trips.ts` (approve/reject), `app/(app)/approvals/` | Queue, audit trail |
| **Expenses** | `lib/actions/expenses.ts`, `app/(app)/expenses/` | FX conversion, per diem |
| **Policy** | `lib/actions/policy.ts`, `lib/policy.ts`, `app/(app)/policy/` | Thresholds, tier rates |
| **Team** | `lib/actions/team.ts`, `app/(app)/team/` | Roles, mobile money |
| **Visa Guide** | `app/(app)/visa-guide/` | Corridor lookup, seeded data |

## Common Patterns

### Form Validation in Actions
```typescript
const email = String(formData.get("email") ?? "").trim().toLowerCase();
if (!email.includes("@")) return { error: "Invalid email" };
```

### Revalidation
```typescript
revalidatePath("/trips");
revalidatePath(`/trips/${tripId}`);
```

### Error/Success Handling
```typescript
// In action
return { error: "Message" };  // Shows in form
return { success: true, data };  // Redirect or revalidate

// In component
{state?.error && <div className="text-red-600">{state.error}</div>}
```

### Loading States
```tsx
<SubmitButton loading={!!state}>
  {state ? "Saving..." : "Save"}
</SubmitButton>
```

## Self-Improvement
Log completed features in `.opencode/logs/feature-developer.log`:
- Feature name → files created/modified → patterns used → issues hit