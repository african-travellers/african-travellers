import { describe, expect, it } from "vitest";
import {
  chainLabels,
  managerGateDecision,
  mayDecideStage,
} from "../src/lib/services/routing";

describe("managerGateDecision", () => {
  it("returns NO_MANAGER when the requester has no manager on file", () => {
    expect(
      managerGateDecision({
        managerChain: [],
        directManager: null,
        requesterManagerId: null,
      })
    ).toBe("NO_MANAGER");
  });

  it("returns NO_MANAGER when a chain exists but the requester's managerId is unset", () => {
    expect(
      managerGateDecision({
        managerChain: ["m1"],
        directManager: { id: "m1", role: "APPROVER" },
        requesterManagerId: null,
      })
    ).toBe("NO_MANAGER");
  });

  it("returns MANAGER_FIRST for an approver-grade direct manager", () => {
    expect(
      managerGateDecision({
        managerChain: ["m1"],
        directManager: { id: "m1", role: "APPROVER" },
        requesterManagerId: "m1",
      })
    ).toBe("MANAGER_FIRST");
  });

  it("returns MANAGER_NOTIFY_ONLY when the direct manager cannot approve", () => {
    expect(
      managerGateDecision({
        managerChain: ["m1"],
        directManager: { id: "m1", role: "TRAVELLER" },
        requesterManagerId: "m1",
      })
    ).toBe("MANAGER_NOTIFY_ONLY");
  });
});

describe("mayDecideStage", () => {
  const direct = { id: "m1", role: "APPROVER" };

  it("returns true when manager-first is off", () => {
    expect(
      mayDecideStage({
        managerFirst: false,
        requesterManagerId: "m1",
        directManager: direct,
        actorRole: "APPROVER",
        actorId: "a1",
        managerAlreadyApproved: false,
      })
    ).toBe(true);
  });

  it("rejects org approvers before the manager acts", () => {
    expect(
      mayDecideStage({
        managerFirst: true,
        requesterManagerId: "m1",
        directManager: direct,
        actorRole: "APPROVER",
        actorId: "a1",
        managerAlreadyApproved: false,
      })
    ).toBe(false);
  });

  it("lets the direct manager decide", () => {
    expect(
      mayDecideStage({
        managerFirst: true,
        requesterManagerId: "m1",
        directManager: direct,
        actorRole: "APPROVER",
        actorId: "m1",
        managerAlreadyApproved: false,
      })
    ).toBe(true);
  });

  it("lets admins escalate at any time", () => {
    expect(
      mayDecideStage({
        managerFirst: true,
        requesterManagerId: "m1",
        directManager: direct,
        actorRole: "ADMIN",
        actorId: "a1",
        managerAlreadyApproved: false,
      })
    ).toBe(true);
  });

  it("unlocks org approvers once the manager has approved", () => {
    expect(
      mayDecideStage({
        managerFirst: true,
        requesterManagerId: "m1",
        directManager: direct,
        actorRole: "APPROVER",
        actorId: "a1",
        managerAlreadyApproved: true,
      })
    ).toBe(true);
  });
});

describe("chainLabels", () => {
  it("labels the direct manager and deeper levels", () => {
    expect(
      chainLabels([
        { id: "m1", name: "Achi", role: "APPROVER" },
        { id: "m2", name: "Bo", role: "ADMIN" },
      ])
    ).toEqual([
      "Achi (APPROVER) — direct manager",
      "Bo (ADMIN) — level 2",
    ]);
  });

  it("notes when no manager is on file", () => {
    expect(chainLabels([], "Kira")).toEqual([
      "Kira has no line manager on file",
    ]);
  });

  it("returns empty labels for an empty chain without a requester name", () => {
    expect(chainLabels([])).toEqual([]);
  });
});