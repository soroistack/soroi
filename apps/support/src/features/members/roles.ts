// Owners and admins may rename and archive any channel. Members only the ones they made.
export function isAdminRole(role: string | null | undefined) {
  return role === "owner" || role === "admin";
}
