export function personName(
  person: { name?: string | null; email?: string | null } | null,
) {
  return person?.name?.trim() || person?.email || "Deleted account";
}
