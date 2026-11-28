// The repository's path on the provider, from its clone URL: owner/name, or a GitLab group path.
export function remotePath(cloneUrl: string, base: string) {
  const prefix = new URL(base).pathname.replace(/\/+$/, "");
  let path = new URL(cloneUrl).pathname
    .replace(/\/+$/, "")
    .replace(/\.git$/, "");
  if (prefix && path.startsWith(`${prefix}/`)) path = path.slice(prefix.length);
  return decodeURIComponent(path.replace(/^\/+/, ""));
}
