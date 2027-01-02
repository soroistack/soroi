export function isAdminRole(role: string | null | undefined) {
  return role === "owner" || role === "admin";
}
