// Accepts only https remotes and drops any user:password part, so credentials live only in the
// token. A host that starts with a dash could pass as an option to git.
export function cleanRemoteUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.host === "" || u.hostname.startsWith("-"))
    return null;
  u.username = "";
  u.password = "";
  u.hash = "";
  return u.toString();
}

// The repo name from the last part of the URL, without .git.
export function nameFromUrl(remote: string) {
  const path = new URL(remote).pathname.replace(/\/+$/, "");
  return path.slice(path.lastIndexOf("/") + 1).replace(/\.git$/, "");
}

// Limits git to https and sends the token as a header. The token goes through git's environment
// (GIT_CONFIG_COUNT), so it never lands in a URL, the repo config or the process list.
export function fetchEnv(token: string) {
  const pairs: [string, string][] = [
    ["protocol.allow", "never"],
    ["protocol.https.allow", "always"],
    ["credential.helper", ""],
  ];
  if (token) {
    const basic = Buffer.from(`x-access-token:${token}`).toString("base64");
    pairs.push(["http.extraHeader", `Authorization: Basic ${basic}`]);
  }
  const out: Record<string, string> = {
    GIT_CONFIG_COUNT: String(pairs.length),
  };
  pairs.forEach(([key, value], i) => {
    out[`GIT_CONFIG_KEY_${i}`] = key;
    out[`GIT_CONFIG_VALUE_${i}`] = value;
  });
  return out;
}
