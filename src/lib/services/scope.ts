// Sub-organisation read-scope: when a parent org's `consolidate` flag is set,
// dashboards/exports may aggregate child orgs' rows by widening the WHERE
// clause to `orgId IN (...children)`. READ-ONLY: this widens reads only and
// never crosses a tenant-write boundary. True row-level security across
// subsidiaries is explicitly a Postgres + SSO hardening milestone.
import { db } from "@/lib/db";

/**
 * Resolve the orgId set for a scope request.
 * - Without `includeSubOrgs`, returns exactly [orgId].
 * - With `includeSubOrgs`, returns orgId plus any direct children
 *   (`parentId`), but ONLY when the parent has `consolidate` enabled —
 *   otherwise the scope does not widen. Guardrail: never walks more than
 *   one level and never touches non-`orgId` scoping columns.
 */
export async function readScope(
  orgId: string,
  includeSubOrgs: boolean
): Promise<string[]> {
  const scope = [orgId];
  if (!includeSubOrgs) return scope;

  const org = await db.organization.findUnique({
    where: { id: orgId },
    select: { consolidate: true },
  });
  if (!org?.consolidate) return scope;

  const children = await db.organization.findMany({
    where: { parentId: orgId },
    select: { id: true },
  });
  for (const c of children) {
    if (!scope.includes(c.id)) scope.push(c.id);
  }
  return scope;
}