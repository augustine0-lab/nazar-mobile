import type { Role } from "@/db/schema";
import type { MsgKey } from "@/lib/i18n";
import type { IconName } from "@/components/ui/Icon";

export type NavItem = {
  href: string;
  label: MsgKey;
  icon: IconName;
};

export type RoleMobileNav = {
  primary: NavItem[];
  overflow: NavItem[];
};

const ROLE_NAV: Record<Role, NavItem[]> = {
  TEACHER: [
    { href: "/teacher", label: "nav.myClass", icon: "kids" },
    { href: "/teacher/week", label: "nav.week", icon: "week" },
    { href: "/teacher/class", label: "nav.classForAll", icon: "classForAll" },
    { href: "/room", label: "nav.room", icon: "room" },
    { href: "/chat", label: "nav.chat", icon: "chat" },
    { href: "/techniques", label: "nav.techniques", icon: "techniques" },
    { href: "/help", label: "nav.help", icon: "help" },
  ],
  PARENT: [
    { href: "/parent", label: "nav.today", icon: "today" },
    { href: "/parent/week", label: "nav.weekReport", icon: "week" },
    { href: "/parent/schedule", label: "nav.schedule", icon: "schedule" },
    { href: "/parent/rewards", label: "nav.rewards", icon: "rewards" },
    { href: "/parent/homework", label: "nav.homework", icon: "homework" },
    { href: "/parent/plan", label: "nav.planConsent", icon: "plan" },
    { href: "/chat", label: "nav.chat", icon: "chat" },
    { href: "/help", label: "nav.help", icon: "help" },
  ],
  PSYCHOLOGIST: [
    { href: "/psych", label: "nav.myKids", icon: "kids" },
    { href: "/room", label: "nav.room", icon: "room" },
    { href: "/chat", label: "nav.chat", icon: "chat" },
    { href: "/techniques", label: "nav.techniques", icon: "techniques" },
    { href: "/help", label: "nav.help", icon: "help" },
  ],
  STUDENT: [
    { href: "/student", label: "nav.myDay", icon: "today" },
    { href: "/student/read", label: "nav.read", icon: "read" },
    { href: "/room", label: "nav.room", icon: "room" },
    { href: "/student/stories", label: "nav.stories", icon: "stories" },
    { href: "/student/rewards", label: "nav.rewards", icon: "rewards" },
  ],
  ADMIN: [
    { href: "/admin", label: "nav.school", icon: "school" },
    { href: "/help", label: "nav.help", icon: "help" },
  ],
};

// Primary bottom-bar order for roles that exceed 5 tabs (4 primary + 1 "More" sheet trigger).
const PRIMARY_HREFS: Partial<Record<Role, string[]>> = {
  TEACHER: ["/teacher", "/teacher/week", "/chat", "/room"],
  PARENT: ["/parent", "/parent/week", "/parent/homework", "/chat"],
};

// Routes that have their own dedicated sibling nav tab (should not highlight the role's root tab).
const DEDICATED_SUBROUTES = new Set([
  "/teacher/week",
  "/teacher/class",
  "/parent/week",
  "/parent/schedule",
  "/parent/rewards",
  "/parent/homework",
  "/parent/plan",
  "/parent/health",
  "/student/read",
  "/student/stories",
  "/student/rewards",
]);

const ROOT_ROUTES = new Set(["/", "/student", "/teacher", "/parent", "/psych", "/admin", "/login"]);

export function getRoleNav(role: Role): NavItem[] {
  return ROLE_NAV[role];
}

export function getMobileNav(role: Role): RoleMobileNav {
  const all = ROLE_NAV[role];
  const preferred = PRIMARY_HREFS[role];
  if (!preferred) {
    return { primary: all, overflow: [] };
  }
  const byHref = new Map(all.map((item) => [item.href, item]));
  const primary = preferred.map((h) => byHref.get(h)!).filter(Boolean);
  const primarySet = new Set(preferred);
  const overflow = all.filter((item) => !primarySet.has(item.href));
  return { primary, overflow };
}

export function isNavActive(href: string, current: string): boolean {
  if (current === href) return true;
  if (!current.startsWith(`${href}/`)) return false;
  // Do not match role root (e.g. "/teacher" or "/parent") when current belongs to a sibling tab route.
  for (const sub of DEDICATED_SUBROUTES) {
    if (sub !== href && (current === sub || current.startsWith(`${sub}/`))) {
      return false;
    }
  }
  return true;
}

export function isOverflowActive(role: Role, current: string): boolean {
  const { primary, overflow } = getMobileNav(role);
  if (overflow.length === 0) return false;
  if (overflow.some((item) => isNavActive(item.href, current))) return true;
  if (primary.some((item) => isNavActive(item.href, current))) return false;
  // Secondary adult routes that live in or belong under the More sheet.
  return (
    current === "/account" ||
    current.startsWith("/notifications") ||
    current.startsWith("/parent/health") ||
    current.startsWith("/parent/recap")
  );
}

export function isRootRoute(pathname: string): boolean {
  const normalized = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return ROOT_ROUTES.has(normalized);
}
