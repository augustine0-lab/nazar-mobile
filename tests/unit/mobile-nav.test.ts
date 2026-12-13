import { describe, expect, it } from "vitest";
import { getMobileNav, getRoleNav, isNavActive, isOverflowActive, isRootRoute } from "@/lib/mobile-nav";
import type { Role } from "@/db/schema";

const ROLES: Role[] = ["STUDENT", "TEACHER", "PARENT", "PSYCHOLOGIST", "ADMIN"];

describe("mobile navigation split", () => {
  it("never exceeds 5 bottom bar slots for any role (including More button)", () => {
    for (const role of ROLES) {
      const { primary, overflow } = getMobileNav(role);
      const slots = primary.length + (overflow.length > 0 ? 1 : 0);
      expect(slots, role).toBeLessThanOrEqual(5);
      expect(primary.length, role).toBeGreaterThanOrEqual(2);
      expect(primary.length + overflow.length, role).toBe(getRoleNav(role).length);
    }
  });

  it("matches exact role tabs from spec for TEACHER and PARENT overflow", () => {
    const teacher = getMobileNav("TEACHER");
    expect(teacher.primary.map((i) => i.href)).toEqual(["/teacher", "/teacher/week", "/chat", "/room"]);
    expect(teacher.overflow.map((i) => i.href)).toEqual(["/teacher/class", "/techniques", "/help"]);

    const parent = getMobileNav("PARENT");
    expect(parent.primary.map((i) => i.href)).toEqual(["/parent", "/parent/week", "/parent/homework", "/chat"]);
    expect(parent.overflow.map((i) => i.href)).toEqual(["/parent/schedule", "/parent/rewards", "/parent/plan", "/help"]);

    expect(getMobileNav("STUDENT").overflow).toEqual([]);
    expect(getMobileNav("PSYCHOLOGIST").overflow).toEqual([]);
    expect(getMobileNav("ADMIN").overflow).toEqual([]);
  });

  it("detects active nested routes and overflow routes", () => {
    expect(isNavActive("/teacher", "/teacher/student/123")).toBe(true);
    expect(isNavActive("/teacher", "/teacher/week")).toBe(false);
    expect(isNavActive("/chat", "/chat/abc")).toBe(true);
    expect(isNavActive("/student/read", "/student/read/42")).toBe(true);
    expect(isNavActive("/student", "/student/read")).toBe(false);
    expect(isOverflowActive("PARENT", "/parent/plan")).toBe(true);
    expect(isOverflowActive("PARENT", "/parent/health")).toBe(true);
    expect(isOverflowActive("PARENT", "/account")).toBe(true);
    expect(isOverflowActive("PARENT", "/parent")).toBe(false);
    expect(isOverflowActive("TEACHER", "/techniques")).toBe(true);
    expect(isOverflowActive("TEACHER", "/account")).toBe(true);
    expect(isOverflowActive("TEACHER", "/notifications")).toBe(true);
    expect(isOverflowActive("PARENT", "/notifications")).toBe(true);
    expect(isOverflowActive("STUDENT", "/student")).toBe(false);
  });

  it("identifies root routes for Android back-button double-tap exit", () => {
    expect(isRootRoute("/student")).toBe(true);
    expect(isRootRoute("/teacher")).toBe(true);
    expect(isRootRoute("/parent")).toBe(true);
    expect(isRootRoute("/psych")).toBe(true);
    expect(isRootRoute("/admin")).toBe(true);
    expect(isRootRoute("/login")).toBe(true);
    expect(isRootRoute("/teacher/student/123")).toBe(false);
    expect(isRootRoute("/parent/week")).toBe(false);
  });
});
