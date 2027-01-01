// Every member reads and saves descriptions. Owners, admins and the person who made a project decide
// about its public page and may delete it.
export function isAdminRole(role: string | null | undefined) {
  return role === "owner" || role === "admin";
}
