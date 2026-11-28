// Only same-site paths, so a crafted link cannot send people to another site after sign-in.
export function safeRedirectPath(path: string | undefined) {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return "/";
  return path;
}
