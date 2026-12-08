export const campusRoles = ["Student", "Teacher", "Staff", "Admin"] as const;
export type CampusRole = (typeof campusRoles)[number];

export type RolePermission =
  | "browseListings"
  | "createReports"
  | "manageOwnReports"
  | "submitClaims"
  | "viewOwnActivity"
  | "submitOnBehalf"
  | "viewAssignedItems"
  | "manageAssignedCustody"
  | "viewAdminOverview"
  | "manageUsers"
  | "moderateListings"
  | "moderateClaims"
  | "managePortalSettings"
  | "viewAuditLog";

const permissionsByRole: Record<CampusRole, readonly RolePermission[]> = {
  Student: ["browseListings", "createReports", "manageOwnReports", "submitClaims", "viewOwnActivity"],
  Teacher: ["browseListings", "createReports", "manageOwnReports", "submitClaims", "viewOwnActivity", "submitOnBehalf"],
  Staff: ["browseListings", "createReports", "manageOwnReports", "submitClaims", "viewOwnActivity", "viewAssignedItems", "manageAssignedCustody"],
  Admin: [
    "browseListings",
    "createReports",
    "manageOwnReports",
    "submitClaims",
    "viewOwnActivity",
    "viewAdminOverview",
    "manageUsers",
    "moderateListings",
    "moderateClaims",
    "managePortalSettings",
    "viewAuditLog",
  ],
};

export function hasPermission(
  user: { role: CampusRole } | null | undefined,
  permission: RolePermission,
): boolean {
  return user !== null && user !== undefined && permissionsByRole[user.role].includes(permission);
}
