import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import type { LookupAddress, LookupOptions } from "node:dns";
import type { IncomingMessage } from "node:http";
import type { CheckResult } from "~/features/monitors/states";
import { env } from "~/platform/env";

const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 1024 * 1024;

export type ProbeInput = {
  url: string;
  expectedStatus: number | null;
  keyword: string | null;
  slowMs: number;
};

export type ProbeOutput = {
  result: CheckResult;
  statusCode: number | null;
  responseMs: number | null;
  error: string | null;
};

// People enter the URLs. The checker must not reach its own network or the host.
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

function isPrivate(address: string) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return blocked.check(mapped[1]!, "ipv4");
  return blocked.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

class ProbeProblem extends Error {}

const PRIVATE_ADDRESS = "The address points to a private network.";

// Local dev and tests check servers on this machine.
const allowPrivate = env.APP_ENV !== "production";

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
      return callback(
        new ProbeProblem(`Cannot find the server ${hostname}.`),
        [],
      );
    }
    if (!allowPrivate && addresses.some((row) => isPrivate(row.address))) {
      return callback(new ProbeProblem(PRIVATE_ADDRESS), []);
    }
    if (options.all) return callback(null, addresses);
    const first = addresses[0]!;
    callback(null, first.address, first.family);
  });
}

function get(url: URL, signal: AbortSignal) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!allowPrivate && isIP(host) && isPrivate(host)) {
    throw new ProbeProblem(PRIVATE_ADDRESS);
  }
  if (url.port && blockedPorts.has(Number(url.port))) {
    throw new ProbeProblem("Checks cannot use this port.");
  }
  const client = url.protocol === "https:" ? https : http;
  return new Promise<IncomingMessage>((resolve, reject) => {
    client
      .get(
        url,
        {
          agent: false,
          lookup: guardedLookup,
          signal,
          headers: {
            accept: "*/*",
            "user-agent": "SoroiMonitor/1 (+https://status.soroi.dev)",
            "cache-control": "no-cache",
          },
        },
        resolve,
      )
      .on("error", reject);
  });
}

async function readText(response: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response as AsyncIterable<Buffer>) {
    chunks.push(chunk);
    size += chunk.byteLength;
    if (size >= MAX_BODY_BYTES) break;
  }
  return Buffer.concat(chunks).toString("utf8");
}

function networkProblem(error: unknown) {
  if (error instanceof ProbeProblem) return error.message;
  const code =
    error instanceof Error && "code" in error ? String(error.code) : "";
  if (code === "ECONNREFUSED") return "The server refused the connection.";
  if (code === "ECONNRESET") return "The server closed the connection.";
  if (
    code.startsWith("CERT_") ||
    code.includes("SELF_SIGNED") ||
    code.includes("TLS")
  ) {
    return "The TLS certificate is not valid.";
  }
  return "The request failed.";
}

const fail = (
  error: string,
  statusCode: number | null = null,
  responseMs: number | null = null,
): ProbeOutput => ({
  result: "fail",
  statusCode,
  responseMs,
  error,
});

// One HTTP GET. Each redirect is checked again, so a public address cannot lead inside.
export async function probe(input: ProbeInput): Promise<ProbeOutput> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const started = performance.now();
  let url = new URL(input.url);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const response = await get(url, signal);
      const statusCode = response.statusCode!;
      const location = response.headers.location;
      if (statusCode >= 300 && statusCode < 400 && location) {
        response.destroy();
        url = new URL(location, url);
        if (url.protocol !== "https:" && url.protocol !== "http:") {
          return fail("A redirect leads to an address that is not http.");
        }
        continue;
      }
      const responseMs = Math.round(performance.now() - started);
      const statusOk =
        input.expectedStatus === null
          ? statusCode >= 200 && statusCode < 300
          : statusCode === input.expectedStatus;
      if (!statusOk) {
        response.destroy();
        return fail(
          input.expectedStatus === null
            ? `The server answered ${statusCode}.`
            : `The server answered ${statusCode}, not ${input.expectedStatus}.`,
          statusCode,
          responseMs,
        );
      }
      if (input.keyword) {
        const text = await readText(response);
        if (!text.includes(input.keyword)) {
          return fail(
            `The page does not contain "${input.keyword}".`,
            statusCode,
            responseMs,
          );
        }
      } else {
        response.destroy();
      }
      return {
        result: responseMs > input.slowMs ? "slow" : "up",
        statusCode,
        responseMs,
        error: null,
      };
    }
    return fail("The address redirects too often.");
  } catch (error) {
    return fail(
      signal.aborted
        ? `No answer within ${TIMEOUT_MS / 1000} s.`
        : networkProblem(error),
    );
  }
}
