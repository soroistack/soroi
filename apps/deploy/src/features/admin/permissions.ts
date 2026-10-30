// Operator console access. The API, route guards, nav and buttons all read it.
// Permissions use the "<resource>.<ability>" form.
export const OPERATOR_PERMISSIONS = [
  "projects.view",
  "projects.manage",
  "workspaces.view",
  "workspaces.suspend",
  "quotas.manage",
  "audit.view",
  "domains.manage",
] as const;

export type OperatorPermission = (typeof OPERATOR_PERMISSIONS)[number];

export const OPERATOR_ROLES = ["operator"] as const;

export type OperatorRole = (typeof OPERATOR_ROLES)[number];

// "*" grants every permission. Add narrower roles here with an explicit list.
const ROLE_PERMISSIONS: Record<
  OperatorRole,
  "*" | readonly OperatorPermission[]
> = { operator: "*" };

export function roleCan(
  role: OperatorRole | null,
  permission: OperatorPermission,
) {
  if (!role) return false;
  const granted = ROLE_PERMISSIONS[role];
  return granted === "*" || granted.includes(permission);
}

export function permissionMapOf(role: OperatorRole | null) {
  return Object.fromEntries(
    OPERATOR_PERMISSIONS.map((permission) => [
      permission,
      roleCan(role, permission),
    ]),
  ) as Record<OperatorPermission, boolean>;
}
