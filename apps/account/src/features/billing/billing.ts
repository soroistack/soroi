export function canSeeBilling(role: string | null) {
  return role === "owner" || role === "admin";
}
