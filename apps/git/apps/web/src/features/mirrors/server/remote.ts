import { outboundFetch } from "~/platform/outbound-fetch";
import { blocksPrivateHosts, pinnedAddress } from "~/platform/pinned-address";

const REFS_PATH = "/info/refs?service=git-upload-pack";
const MAX_REDIRECTS = 5;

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

const basicAuth = (token: string) =>
  `Basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`;

// Limits git to https and sends the token as a header. The token goes through git's environment
// (GIT_CONFIG_COUNT), so it never lands in a URL, the repo config or the process list.
export async function fetchEnv(remote: string, token: string) {
  const pairs: [string, string][] = [
    ["protocol.allow", "never"],
    ["protocol.https.allow", "always"],
    ["credential.helper", ""],
  ];
  if (token)
    pairs.push(["http.extraHeader", `Authorization: ${basicAuth(token)}`]);
  if (blocksPrivateHosts()) {
    pairs.push(["http.followRedirects", "false"]);
    const { hostname, port } = new URL(remote);
    const address = await pinnedAddress(hostname);
    if (address)
      pairs.push([
        "http.curloptResolve",
        `${hostname}:${port || "443"}:${address}`,
      ]);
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

const sameHost = (a: string, b: string) => new URL(a).host === new URL(b).host;

async function followRedirects(remote: string, token: string) {
  let url = remote;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const asked = url.replace(/\/+$/, "") + REFS_PATH;
    const res = await outboundFetch(asked, {
      headers:
        token && sameHost(url, remote)
          ? { authorization: basicAuth(token) }
          : {},
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    await res.body?.cancel();
    const location = res.headers.get("location");
    if (res.status < 300 || res.status >= 400 || !location) return url;
    const next = new URL(location, asked).toString();
    const clean = next.endsWith(REFS_PATH)
      ? cleanRemoteUrl(next.slice(0, -REFS_PATH.length))
      : null;
    if (!clean) throw new Error("The remote redirects to another kind of page");
    url = clean;
  }
  throw new Error("The remote redirects too often");
}

export async function openRemote(remote: string, token: string) {
  const url = blocksPrivateHosts()
    ? await followRedirects(remote, token)
    : remote;
  return { url, env: await fetchEnv(url, sameHost(url, remote) ? token : "") };
}
