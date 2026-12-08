// Browser-safe. "mari.tamm@example.com" gives "Mari". Other members never see the e-mail itself.
export function nameFromEmail(email: string) {
  const first = email.split("@")[0]!.split(/[._+-]/)[0] || email;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

export function displayName(member: { name: string | null; email: string }) {
  return member.name?.trim() || nameFromEmail(member.email);
}
