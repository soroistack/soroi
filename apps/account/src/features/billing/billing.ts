// Owners and admins see billing, as in Deploy. An unknown role sees nothing.
export function canSeeBilling(role: string | null) {
  return role === "owner" || role === "admin";
}
