import { createHmac, randomBytes } from "node:crypto";
import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import type { LookupAddress, LookupOptions } from "node:dns";
import { env } from "~/platform/env";

const MAX_ANSWER = 2000;

export function newSigningSecret() {
  return `whsec_${randomBytes(24).toString("base64")}`;
}

/**
 * Signs like Standard Webhooks (standardwebhooks.com): base64 HMAC-SHA256 of "id.timestamp.body"
 * with the base64 key after "whsec_". The svix-* names hold the same values, because apps that
 * come from Resend check those.
 */
export function signatureHeaders(
  secret: string,
  id: string,
  body: string,
  now = new Date(),
) {
  const timestamp = Math.floor(now.getTime() / 1000).toString();
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signature = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");
  return Object.fromEntries(
    ["webhook", "svix"].flatMap((prefix) => [
      [`${prefix}-id`, id],
      [`${prefix}-timestamp`, timestamp],
      [`${prefix}-signature`, `v1,${signature}`],
    ]),
  );
}

// Loopback, private, link-local, shared and multicast ranges. A receiver there could be
// a service inside the server's own network, so production refuses them.
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const)
  blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 127],
  ["64:ff9b::", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  blocked.addSubnet(net, prefix, "ipv6");

export function isPrivateAddress(address: string) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return blocked.check(mapped[1]!, "ipv4");
  const family = isIP(address);
  if (!family) return true;
  return blocked.check(address, family === 4 ? "ipv4" : "ipv6");
}

const privateAllowed = () => env.APP_ENV !== "production";

/** Why a receiver URL cannot be used, or null when it can. */
export function receiverUrlProblem(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "Give a full URL, like https://example.com/hook.";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    return "The URL must start with https://.";
  if (url.username || url.password)
    return "Put no user name or password in the URL.";
  if (privateAllowed()) return null;
  if (url.protocol !== "https:") return "The URL must start with https://.";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isPrivateAddress(host))
    return "Send cannot send to a private network address.";
  if (host === "localhost" || host.endsWith(".localhost"))
    return "Send cannot send to a private network address.";
  return null;
}

// Checks the address the connection really uses, so a DNS answer that changes after
// the URL check still cannot reach a private address.
function guardedLookup(
  hostname: string,
  options: LookupOptions,
  callback: (
    error: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number,
  ) => void,
) {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    const bad = addresses.find((item) => isPrivateAddress(item.address));
    if (bad && !privateAllowed())
      return callback(
        Object.assign(new Error("private network address"), {
          code: "EPRIVATE",
        }),
        [],
      );
    if (options.all) return callback(null, addresses);
    const first = addresses[0]!;
    callback(null, first.address, first.family);
  });
}

export type PostResult =
  | { ok: true; status: number }
  | { ok: false; status: number | null; error: string };

/** POSTs JSON once. No redirects: a 3xx counts as a failure. */
export function postJson(
  target: string,
  body: string,
  headers: Record<string, string>,
  timeoutMs = 10_000,
): Promise<PostResult> {
  const problem = receiverUrlProblem(target);
  if (problem)
    return Promise.resolve({ ok: false, status: null, error: problem });
  const url = new URL(target);
  const client = url.protocol === "https:" ? https : http;
  return new Promise((resolve) => {
    const request = client.request(
      url,
      {
        method: "POST",
        lookup: guardedLookup,
        // For the whole call. An idle timeout never ends an answer that drips on, and one
        // open call holds back the webhooks of every workspace.
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(body).toString(),
          "user-agent": "Soroi-Send-Webhooks/1.0",
          ...headers,
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        let answer = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          if (answer.length < MAX_ANSWER) answer += chunk;
        });
        response.on("end", () => {
          if (status >= 200 && status < 300) resolve({ ok: true, status });
          else
            resolve({
              ok: false,
              status,
              error: `HTTP ${status}${answer ? `: ${answer.slice(0, 200)}` : ""}`,
            });
        });
        response.on("error", (error) =>
          resolve({ ok: false, status, error: error.message }),
        );
      },
    );
    request.on("error", (error: NodeJS.ErrnoException) =>
      resolve({
        ok: false,
        status: null,
        error:
          error.code === "EPRIVATE"
            ? "Send cannot send to a private network address."
            : error.name === "AbortError"
              ? `No full answer in ${timeoutMs / 1000} seconds`
              : error.message,
      }),
    );
    request.end(body);
  });
}
