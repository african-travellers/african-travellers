import { describe, expect, it } from "vitest";
import {
  assertPermission,
  hasPermission,
  permissionsForUser,
} from "../src/lib/session";

describe("permissionsForUser", () => {
  it("maps a seeded role to its fixed set", () => {
    const perms = permissionsForUser({ role: "APPROVER" });
    expect(perms).toContain("trips.approve");
    expect(perms).toContain("settings.read");
    expect(perms).not.toContain("payments.execute");
  });

  it("grants nothing sensitive to travellers", () => {
    const perms = permissionsForUser({ role: "TRAVELLER" });
    expect(perms).toContain("trips.create");
    expect(perms).not.toContain("user.manage");
  });

  it("unions custom-role CSV grants on top of the base role", () => {
    const perms = permissionsForUser({
      role: "TRAVELLER",
      customRole: { permissions: "payments.execute,trips.approve" },
    });
    expect(perms).toContain("trips.create");
    expect(perms).toContain("payments.execute");
    expect(perms).toContain("trips.approve");
  });

  it("dedups merged grants", () => {
    const perms = permissionsForUser({
      role: "ADMIN",
      customRole: { permissions: "settings.read,settings.read" },
    });
    expect(perms.filter((p) => p === "settings.read")).toHaveLength(1);
  });
});

describe("hasPermission / assertPermission", () => {
  it("is true for an ADMIN on every permission", () => {
    expect(hasPermission({ role: "ADMIN" }, "payments.execute")).toBe(true);
  });

  it("is false when neither role nor custom grant cover the permission", () => {
    expect(
      hasPermission({ role: "TRAVELLER" }, "policy.edit")
    ).toBe(false);
  });

  it("passes a custom-granted permission", () => {
    expect(
      hasPermission(
        { role: "TRAVELLER", customRole: { permissions: "policy.edit" } },
        "policy.edit"
      )
    ).toBe(true);
  });

  it("throws for a denied permission", () => {
    expect(() =>
      assertPermission({ role: "APPROVER" }, "payments.execute")
    ).toThrow("Permission denied");
  });

  it("does not throw for a granted permission", () => {
    expect(() =>
      assertPermission({ role: "ADMIN" }, "audit.read")
    ).not.toThrow();
  });
});