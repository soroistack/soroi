import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import type { IncomingMessage } from "node:http";
import type { LookupFunction } from "node:net";

// Link previews fetch pages that people paste. Without these checks a pasted link could make
// the server read its own network: 127.0.0.1, the Docker network or the cloud metadata address.
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 127],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  blocked.addSubnet(net, prefix, "ipv6");

// Node's BlockList also checks IPv4 addresses against IPv6 ranges, so a ::ffff:0:0/96 rule
// would block every IPv4 address. Mapped addresses are unwrapped and checked as IPv4 instead.
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  if (family === 6 && address.toLowerCase().startsWith("::ffff:")) {
    const inner = address.slice(7);
    return isIP(inner) === 4 && isPublicAddress(inner);
  }
  return !blocked.check(address, family === 4 ? "ipv4" : "ipv6");
}

// Checks the address at connect time, so a DNS answer cannot change between the check and the request.
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    const list = addresses as { address: string; family: number }[];
    const bad = list.find((item) => !isPublicAddress(item.address));
    if (!list.length || bad)
      return callback(
        Object.assign(new Error(`${hostname} is not a public address`), {
          code: "EPRIVATE",
        }),
        "",
        0,
      );
    if (options.all) return callback(null, list as never, 0);
    callback(null, list[0]!.address, list[0]!.family);
  });
};

export const USER_AGENT =
  "Mozilla/5.0 (compatible; SoroiFeed/1.0; +https://feed.soroi.dev)";

export type FetchResult = {
  url: string;
  status: number;
  contentType: string;
  body: Buffer;
};

// A link the server will not fetch. The message is written for people.
export function refused(message: string) {
  return Object.assign(new Error(message), { refused: true as const });
}

export function isRefused(error: unknown): error is Error & { refused: true } {
  return error instanceof Error && "refused" in error;
}

// Only http and https on their usual ports. A link to a raw IP must be public too.
export function checkUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw refused("Not a link.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw refused("Only http and https links work.");
  if (url.port && url.port !== "80" && url.port !== "443")
    throw refused("Links with a port do not get a preview.");
  if (url.username || url.password)
    throw refused("Links with a password do not get a preview.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host))
    throw refused("That address is not public.");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    !host.includes(".")
  )
    throw refused("That address is not public.");
  return url;
}

function decode(response: IncomingMessage) {
  const encoding = (response.headers["content-encoding"] ?? "").toLowerCase();
  if (encoding === "gzip") return response.pipe(createGunzip());
  if (encoding === "br") return response.pipe(createBrotliDecompress());
  if (encoding === "deflate") return response.pipe(createInflate());
  return response;
}

function getOnce(
  url: URL,
  options: { accept: string; maxBytes: number; signal: AbortSignal },
) {
  return new Promise<FetchResult & { location?: string }>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const request = client.get(
      url,
      {
        lookup: publicLookup,
        signal: options.signal,
        headers: {
          "user-agent": USER_AGENT,
          accept: options.accept,
          "accept-language": "en,*;q=0.5",
          "accept-encoding": "gzip, br, deflate",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && response.headers.location) {
          response.resume();
          resolve({
            url: url.toString(),
            status,
            contentType: "",
            body: Buffer.alloc(0),
            location: response.headers.location,
          });
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        const stream = decode(response);
        stream.on("data", (chunk: Buffer) => {
          size += chunk.length;
          // A page is read only up to the limit. Its <head> comes first, which is all a preview needs.
          if (size > options.maxBytes) {
            chunks.push(chunk);
            request.destroy();
            stream.destroy();
            finish();
            return;
          }
          chunks.push(chunk);
        });
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve({
            url: url.toString(),
            status,
            contentType: String(response.headers["content-type"] ?? ""),
            body: Buffer.concat(chunks).subarray(0, options.maxBytes),
          });
        };
        stream.on("end", finish);
        stream.on("error", (error) =>
          size > options.maxBytes ? finish() : reject(error),
        );
      },
    );
    request.on("error", reject);
  });
}

// GET with up to 4 redirects. Each hop is checked again, so a public page cannot redirect inside.
export async function safeGet(
  raw: string,
  options: { accept?: string; maxBytes?: number; timeoutMs?: number } = {},
): Promise<FetchResult> {
  const signal = AbortSignal.timeout(options.timeoutMs ?? 6000);
  let url = checkUrl(raw);
  for (let hop = 0; hop < 5; hop++) {
    const result = await getOnce(url, {
      accept: options.accept ?? "text/html,application/xhtml+xml,*/*;q=0.5",
      maxBytes: options.maxBytes ?? 1024 * 1024,
      signal,
    });
    if (!result.location) return result;
    url = checkUrl(new URL(result.location, url).toString());
  }
  throw refused("Too many redirects.");
}

export async function safeGetJson<T>(raw: string): Promise<T | null> {
  try {
    const result = await safeGet(raw, {
      accept: "application/json",
      maxBytes: 256 * 1024,
    });
    if (result.status !== 200) return null;
    return JSON.parse(result.body.toString("utf8")) as T;
  } catch {
    return null;
  }
}
