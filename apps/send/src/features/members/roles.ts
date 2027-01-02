// Owners and admins set up domains, keys and webhooks. Members read the log.
export function isAdminRole(role: string | null | undefined) {
  return role === "owner" || role === "admin";
}
