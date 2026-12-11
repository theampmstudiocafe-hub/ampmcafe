export type AppRole =
  | "owner"
  | "kitchen_staff"
  | "cafe_front_desk"
  | "reception"
  | "member"
  | "trial_member";

export const ROLE_PRECEDENCE: readonly AppRole[] = [
  "owner",
  "kitchen_staff",
  "cafe_front_desk",
  "reception",
  "member",
  "trial_member",
] as const;

export const STAFF_ROLES: readonly AppRole[] = [
  "owner",
  "kitchen_staff",
  "cafe_front_desk",
  "reception",
] as const;

export const OWNER_ONLY_ROLES: readonly AppRole[] = ["owner"] as const;
export const MANAGEMENT_ROLES: readonly AppRole[] = OWNER_ONLY_ROLES;
export const ADMIN_ONLY_ROLES: readonly AppRole[] = OWNER_ONLY_ROLES;

export const KDS_ROLES: readonly AppRole[] = ["owner", "kitchen_staff"] as const;
export const POS_ROLES: readonly AppRole[] = ["owner", "cafe_front_desk"] as const;
export const RECEPTION_ROLES: readonly AppRole[] = ["owner", "reception"] as const;
export const MEMBER_ROLES: readonly AppRole[] = ["member", "trial_member"] as const;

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

export function isStaffRole(roleOrRoles: AppRole | readonly string[] | string | null | undefined): boolean {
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
      return "/admin";
    case "kitchen_staff":
      return "/admin/kds";
    case "cafe_front_desk":
      return "/admin/pos";
    case "reception":
      return "/admin/bookings";
    default:
      return "/dashboard";
  }
}

export function getRoleLabel(role: AppRole | string): string {
  switch (role) {
    case "owner":
      return "Owner";
    case "kitchen_staff":
      return "Kitchen Staff";
    case "cafe_front_desk":
      return "Café Front Desk";
    case "reception":
      return "Reception";
    case "trial_member":
      return "Trial Member";
    case "member":
      return "Member";
    default:
      return String(role).replace(/_/g, " ");
  }
}

export function isAdminRouteAllowedForRole(role: AppRole, path: string): boolean {
  if (role === "owner") return true;
  if (role === "kitchen_staff") return path === "/admin/kds";
  if (role === "cafe_front_desk") return path === "/admin/pos" || path === "/admin/tables";
  if (role === "reception") return path === "/admin/bookings" || path === "/admin/members";
  return false;
}

export function isSafeRedirectPath(target: string | null | undefined): target is string {
  if (!target || typeof target !== "string") return false;
  if (!target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) return false;
  return true;
}
