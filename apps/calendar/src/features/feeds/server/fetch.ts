import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import type { LookupAddress, LookupOptions } from "node:dns";
import type { IncomingMessage } from "node:http";

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 20_000;

// The server downloads links that people paste. It must not reach its own network or the host.
const blocked = new BlockList();
for (const [net, bits] of [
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
] as const) {
  blocked.addSubnet(net, bits, "ipv4");
}
for (const [net, bits] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net, bits, "ipv6");
}

const blockedPorts = new Set([
  0, 1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77,
  79, 87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135,
  137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531,
  532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720,
  1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668,
  6669, 6679, 6697, 10080,
]);

const PRIVATE_ADDRESS = "This link points to a private network.";

// A message for the person: the link is wrong or its server failed.
export function feedError(message: string) {
  return Object.assign(new Error(message), { feedProblem: true as const });
}

export function isFeedError(error: unknown): error is Error {
  return error instanceof Error && "feedProblem" in error;
}

function isPrivate(address: string) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return blocked.check(mapped[1]!, "ipv4");
  return blocked.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

// webcal:// is https with another name. Google and Apple hand out such links.
export function normalizeFeedUrl(raw: string) {
  const text = raw.trim().replace(/^webcals?:\/\//i, "https://");
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw feedError(
      "This is not a link. Paste an https:// or webcal:// address.",
    );
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw feedError("The link must start with https:// or webcal://.");
  }
  if (url.username || url.password) {
    throw feedError("Links with a user name or password are not supported.");
  }
  return url.toString();
}

function guardedLookup(
  hostname: string,
  options: LookupOptions,
  callback: (
    error: Error | null,
    address: string | LookupAddress[],
    family?: number,
  ) => void,
) {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      return callback(feedError(`Cannot find the server ${hostname}.`), []);
    }
    if (addresses.some((row) => isPrivate(row.address))) {
      return callback(feedError(PRIVATE_ADDRESS), []);
    }
    if (options.all) return callback(null, addresses);
    const first = addresses[0]!;
    callback(null, first.address, first.family);
  });
}

function get(url: URL) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isPrivate(host)) throw feedError(PRIVATE_ADDRESS);
  if (url.port && blockedPorts.has(Number(url.port))) {
    throw feedError("Links cannot use this port.");
  }
  const client = url.protocol === "https:" ? https : http;
  return new Promise<IncomingMessage>((resolve, reject) => {
    client
      .get(
        url,
        {
          agent: false,
          lookup: guardedLookup,
          signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: {
            accept: "text/calendar, */*",
            "user-agent": "SoroiCalendar/1",
          },
        },
        resolve,
      )
      .on("error", reject);
  });
}

async function readLimited(response: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response as AsyncIterable<Buffer>) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw feedError("The calendar is larger than 10 MB.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// Downloads an iCal feed. Each redirect is checked again, so a public link cannot lead inside.
export async function downloadFeed(link: string) {
  let url = new URL(normalizeFeedUrl(link));
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: IncomingMessage;
    try {
      response = await get(url);
    } catch (error) {
      if (isFeedError(error)) throw error;
      throw feedError("The calendar's server did not answer.");
    }
    const status = response.statusCode!;
    const next = response.headers.location;
    if (status >= 300 && status < 400 && next) {
      response.destroy();
      url = new URL(normalizeFeedUrl(new URL(next, url).toString()));
      continue;
    }
    if (status < 200 || status >= 300) {
      response.destroy();
      throw feedError(
        status === 404
          ? "The calendar is not at this link anymore."
          : `The calendar's server answered ${status}.`,
      );
    }
    const text = await readLimited(response);
    if (!text.includes("BEGIN:VCALENDAR")) {
      throw feedError("This link does not give an iCal calendar.");
    }
    return text;
  }
  throw feedError("The link redirects too often.");
}
