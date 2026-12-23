import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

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

async function checkHost(url: URL) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [host]
    : (await lookup(host, { all: true }).catch(() => [])).map(
        (row) => row.address,
      );
  if (addresses.length === 0) {
    throw feedError(`Cannot find the server ${url.hostname}.`);
  }
  if (addresses.some(isPrivate)) {
    throw feedError("This link points to a private network.");
  }
}

async function readLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw feedError("The calendar is larger than 10 MB.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// Downloads an iCal feed. Each redirect is checked again, so a public link cannot lead inside.
export async function downloadFeed(link: string) {
  let url = new URL(normalizeFeedUrl(link));
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await checkHost(url);
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          accept: "text/calendar, */*",
          "user-agent": "SoroiCalendar/1",
        },
      });
    } catch {
      throw feedError("The calendar's server did not answer.");
    }
    const next = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && next) {
      url = new URL(normalizeFeedUrl(new URL(next, url).toString()));
      continue;
    }
    if (!response.ok) {
      throw feedError(
        response.status === 404
          ? "The calendar is not at this link anymore."
          : `The calendar's server answered ${response.status}.`,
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
