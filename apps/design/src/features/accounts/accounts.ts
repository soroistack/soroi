// Only same-site paths, so a crafted link cannot send people to another site after sign-in.
export function safeRedirectPath(path: string | undefined) {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return "/";
  return path;
}

export function signupAllowed(email: string, domains: string[]) {
  if (domains.length === 0) return true;
  const domain = email.split("@").at(-1)?.toLowerCase() ?? "";
  return domains.includes(domain);
}
