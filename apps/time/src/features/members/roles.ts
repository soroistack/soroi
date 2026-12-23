// Owners and admins see everyone's hours, export them, lock periods and ask questions.
// Members track and fix their own hours.
export function isAdminRole(role: string | null | undefined) {
  return role === "owner" || role === "admin";
}
