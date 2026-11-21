export type AppRole =
  | "owner"
  | "admin"
  | "manager"
  | "front_desk"
  | "trainer"
  | "kitchen_staff"
  | "inventory_staff"
  | "member";

export const ROLE_PRECEDENCE: readonly AppRole[] = [
  "owner",
  "admin",
  "manager",
  "front_desk",
  "kitchen_staff",
  "inventory_staff",
  "trainer",
  "member",
] as const;

export const STAFF_ROLES: readonly AppRole[] = [
  "owner",
  "admin",
  "manager",
  "front_desk",
  "trainer",
  "kitchen_staff",
  "inventory_staff",
] as const;

export const MANAGEMENT_ROLES: readonly AppRole[] = [
  "owner",
  "admin",
  "manager",
] as const;

export const ADMIN_ONLY_ROLES: readonly AppRole[] = ["owner", "admin"] as const;

const VALID_ROLE_SET = new Set<string>(ROLE_PRECEDENCE);
const STAFF_ROLE_SET = new Set<string>(STAFF_ROLES);

export function normalizeRoles(rawRoles: Array<string | null | undefined> | null | undefined): AppRole[] {
  if (!rawRoles || rawRoles.length === 0) return ["member"];
  const unique = Array.from(
    new Set(rawRoles.filter((r): r is AppRole => typeof r === "string" && VALID_ROLE_SET.has(r)))
  );
  return unique.length > 0 ? unique : ["member"];
}

export function resolvePrimaryRole(roles: readonly AppRole[]): AppRole {
  for (const role of ROLE_PRECEDENCE) {
    if (roles.includes(role)) return role;
  }
  return "member";
}

export function isStaffRole(roleOrRoles: AppRole | readonly AppRole[] | string | null | undefined): boolean {
  if (!roleOrRoles) return false;
  if (Array.isArray(roleOrRoles)) {
    return roleOrRoles.some((r) => STAFF_ROLE_SET.has(r));
  }
  return STAFF_ROLE_SET.has(roleOrRoles as string);
}

export function hasAnyRole(userRoles: readonly AppRole[], allowedRoles: readonly AppRole[]): boolean {
  return userRoles.some((r) => allowedRoles.includes(r));
}

export function getStaffLandingPath(role: AppRole): string {
  switch (role) {
    case "owner":
    case "admin":
    case "manager":
      return "/admin";
    case "front_desk":
    case "trainer":
      return "/admin/bookings";
    case "kitchen_staff":
      return "/admin/kds";
    case "inventory_staff":
      return "/admin/inventory";
    default:
      return "/dashboard";
  }
}

export function isSafeRedirectPath(target: string | null | undefined): target is string {
  if (!target || typeof target !== "string") return false;
  if (!target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) return false;
  return true;
}
