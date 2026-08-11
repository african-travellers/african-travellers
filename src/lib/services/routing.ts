// Manager-first approval routing. `User.managerId` already exists and was
// previously used only for notifications; when the policy flag
// `managerApprovalRequired` is set, the requester's line-manager chain faces
// approval first, falling back to the org's approver set when no chain
// resolves. All reads are org-scoped.
import { db } from "@/lib/db";

export type ApprovalStep = {
  role: "MANAGER" | "ORG_APPROVER" | "FINAL";
  userIds: string[];
  label: string;
};

function firstManagerIds(policy?: { managerApprovalRequired?: boolean | null } | null) {
  return policy?.managerApprovalRequired ?? false;
}

/**
 * Walk the manager chain upward from `startUserId` (max depth 5, guards against
 * accidental cycles via a visited set). Returns active org users in order
 * org-manager-up, and the ids resolved even if the manager holds a non-approver
 * role (they are "notify-only" faces — see `resolveApprovalPath`).
 */
export async function resolveManagerChain(
  orgId: string,
  startUserId: string
): Promise<{ id: string; name: string; role: string }[]> {
  const chain: { id: string; name: string; role: string }[] = [];
  const visited = new Set<string>();
  let currentId: string | null = startUserId;

  for (let depth = 0; depth < 5 && currentId; depth++) {
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const profile: { managerId: string | null } | null = await db.user.findFirst({
      where: { id: currentId, orgId, isActive: true },
      select: { managerId: true },
    });
    if (!profile || !profile.managerId) break;
    currentId = profile.managerId;
    const manager: { id: string; name: string; role: string } | null = await db.user.findFirst({
      where: { id: currentId, orgId, isActive: true },
      select: { id: true, name: true, role: true },
    });
    if (manager) chain.push(manager);
  }
  return chain;
}

/**
 * The approval path a pending trip should route through:
 * - MANAGER step: the requester's direct manager (first one in the chain with
 *   an approver-grade role) when managerApprovalRequired is set AND a chain
 *   resolves. Managers without an approver role appear as notify-only.
 * - ORG_APPROVER step: the org's role-based approver set (fallback / following
 *   step).
 * - FINAL step: ADMIN/TRAVEL_MANAGER final sign-off only when approvalLevels>1.
 */
export async function resolveApprovalPath(input: {
  orgId: string;
  requesterId: string;
  policy?: { managerApprovalRequired?: boolean | null; approvalLevels?: number | null } | null;
}): Promise<ApprovalStep[]> {
  const steps: ApprovalStep[] = [];
  const managerFirst = firstManagerIds(input.policy);

  if (managerFirst) {
    const requester = await db.user.findFirst({
      where: { id: input.requesterId, orgId: input.orgId },
      select: { managerId: true },
    });
    if (requester?.managerId) {
      const chain = await resolveManagerChain(input.orgId, input.requesterId);
      const direct = chain[0];
      if (direct) {
        const approverGrade = ["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(direct.role);
        steps.push({
          role: "MANAGER",
          userIds: [direct.id],
          label: `${direct.name} (${approverGrade ? "manager approval" : "manager — notify only"})`,
        });
        if (!approverGrade) {
          // The manager can't decide; org approvers face next.
          steps.push({
            role: "ORG_APPROVER",
            userIds: await approverIdsForStep(input.orgId, input.requesterId),
            label: "Manager cannot approve — organisation approvers",
          });
        }
      } else {
        steps.push({
          role: "MANAGER",
          userIds: [],
          label: "Unresolved manager chain — falling back to organisation approvers",
        });
      }
    } else {
      steps.push({
        role: "ORG_APPROVER",
        userIds: await approverIdsForStep(input.orgId, input.requesterId),
        label: "No manager on file — organisation approvers",
      });
    }
  } else {
    steps.push({
      role: "ORG_APPROVER",
      userIds: await approverIdsForStep(input.orgId, input.requesterId),
      label: "Organisation approvers",
    });
  }

  const levels = Math.max(1, Math.min(input.policy?.approvalLevels ?? 1, 2));
  if (levels > 1) {
    const finals = await db.user.findMany({
      where: { orgId: input.orgId, role: { in: ["ADMIN", "TRAVEL_MANAGER"] }, isActive: true },
      select: { id: true, name: true },
    });
    steps.push({
      role: "FINAL",
      userIds: finals.map((f) => f.id),
      label: finals.length
        ? `Final sign-off — ${finals.map((f) => f.name).join(", ")}`
        : "Final sign-off — no admins on file",
    });
  }

  return steps;
}

async function approverIdsForStep(orgId: string, requesterId: string): Promise<string[]> {
  const users = await db.user.findMany({
    where: {
      orgId,
      role: { in: ["ADMIN", "TRAVEL_MANAGER", "APPROVER"] },
      isActive: true,
      id: { not: requesterId },
    },
    select: { id: true },
  });
  return users.map((u) => u.id);
}

/**
 * The user ids to notify when a pending trip is created. When manager-first
 * routing is on and a chain resolves, the direct manager is notified first;
 * otherwise the org approver set is used (replaces `approverIds`).
 */
export async function submissionApproverIds(input: {
  orgId: string;
  requesterId: string;
  policy?: { managerApprovalRequired?: boolean | null } | null;
}): Promise<string[]> {
  if (!firstManagerIds(input.policy)) {
    return approverIdsForStep(input.orgId, input.requesterId);
  }
  const requester = await db.user.findFirst({
    where: { id: input.requesterId, orgId: input.orgId },
    select: { managerId: true },
  });
  if (requester?.managerId) {
    const chain = await resolveManagerChain(input.orgId, input.requesterId);
    const direct = chain[0];
    if (direct) return [direct.id];
  }
  return approverIdsForStep(input.orgId, input.requesterId);
}

/** Pure, testable summary of a manager chain for preview UI. */
export function chainLabels(
  chain: { id: string; name: string; role: string }[],
  requesterName?: string
): string[] {
  const labels = chain.map((m, i) =>
    i === 0 ? `${m.name} (${m.role}) — direct manager` : `${m.name} (${m.role}) — level ${i + 1}`
  );
  if (labels.length === 0 && requesterName) {
    labels.push(`${requesterName} has no line manager on file`);
  }
  return labels;
}

export type ChainInput = {
  id: string;
  managerId?: string | null;
  role: string;
};

/**
 * Who may act at a given approval stage when manager-first routing is ON.
 * Pure — the caller resolves the chain. Returns a decision for the gate:
 * - "MANAGER_FIRST": only the direct manager acted on so far (or admin/TM
 *   escalation); org approvers may not jump the queue.
 * - "MANAGER_NOTIFY_ONLY": the manager lacks an approver role, so org
 *   approvers may face immediately.
 * - "NO_MANAGER": no manager on file — org approvers face (fallback).
 */
export function managerGateDecision(input: {
  managerChain: string[]; // direct manager id first
  directManager: ChainInput | null;
  requesterManagerId?: string | null;
}): "MANAGER_FIRST" | "MANAGER_NOTIFY_ONLY" | "NO_MANAGER" {
  if (!input.requesterManagerId) return "NO_MANAGER";
  if (!input.directManager) return "NO_MANAGER";
  if (!input.managerChain.includes(input.directManager.id)) return "NO_MANAGER";
  const approverGrade = ["ADMIN", "TRAVEL_MANAGER", "APPROVER"].includes(input.directManager.role);
  if (!approverGrade) return "MANAGER_NOTIFY_ONLY";
  return "MANAGER_FIRST";
}

/**
 * Gate check for `decideTripForUser`: true when the deciding user may act now.
 * managerFirst = policy.managerApprovalRequired. `directManagerRole` and
 * `requesterManagerId` let the caller decide without a DB round-trip.
 */
export function mayDecideStage(options: {
  managerFirst: boolean;
  requesterManagerId?: string | null;
  directManager: ChainInput | null;
  actorRole: string;
  actorId: string;
  managerAlreadyApproved: boolean;
}): boolean {
  if (!options.managerFirst || !options.requesterManagerId || !options.directManager) return true;
  const gate = managerGateDecision({
    managerChain: [options.directManager.id],
    directManager: options.directManager,
    requesterManagerId: options.requesterManagerId,
  });
  if (gate === "MANAGER_NOTIFY_ONLY" || gate === "NO_MANAGER") return true;
  // MANAGER_FIRST — only the manager decides, admins/TMs escalate, or the
  // manager already did and org approvers may now weigh in.
  return (
    options.actorId === options.directManager.id ||
    ["ADMIN", "TRAVEL_MANAGER"].includes(options.actorRole) ||
    options.managerAlreadyApproved
  );
}