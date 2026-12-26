import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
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

function isPrivate(address: string) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return blocked.check(mapped[1]!, "ipv4");
  return blocked.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

class ProbeProblem extends Error {}

// Local dev and tests check servers on this machine.
const allowPrivate = env.APP_ENV !== "production";

async function checkHost(url: URL) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [host]
    : (await lookup(host, { all: true }).catch(() => [])).map(
        (row) => row.address,
      );
  if (addresses.length === 0) {
    throw new ProbeProblem(`Cannot find the server ${url.hostname}.`);
  }
  if (!allowPrivate && addresses.some(isPrivate)) {
    throw new ProbeProblem("The address points to a private network.");
  }
}

async function readText(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
    if (size >= MAX_BODY_BYTES) {
      await reader.cancel();
      break;
    }
  }
  return Buffer.concat(chunks).toString("utf8");
}

function networkProblem(error: unknown) {
  if (error instanceof ProbeProblem) return error.message;
  if (error instanceof Error && error.name === "TimeoutError") {
    return `No answer within ${TIMEOUT_MS / 1000} s.`;
  }
  const code =
    error instanceof Error &&
    error.cause instanceof Error &&
    "code" in error.cause
      ? String(error.cause.code)
      : "";
  if (code === "ECONNREFUSED") return "The server refused the connection.";
  // fetch refuses ports such as 25 or 6000 before it connects.
  if (
    error instanceof Error &&
    error.cause instanceof Error &&
    error.cause.message === "bad port"
  ) {
    return "Checks cannot use this port.";
  }
  if (code === "ECONNRESET") return "The server closed the connection.";
  if (code === "ENOTFOUND") return "Cannot find the server.";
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
      await checkHost(url);
      const response = await fetch(url, {
        redirect: "manual",
        signal,
        headers: {
          "user-agent": "SoroiMonitor/1 (+https://status.soroi.dev)",
          "cache-control": "no-cache",
        },
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        url = new URL(location, url);
        if (url.protocol !== "https:" && url.protocol !== "http:") {
          return fail("A redirect leads to an address that is not http.");
        }
        continue;
      }
      const responseMs = Math.round(performance.now() - started);
      const statusCode = response.status;
      const statusOk =
        input.expectedStatus === null
          ? statusCode >= 200 && statusCode < 300
          : statusCode === input.expectedStatus;
      if (!statusOk) {
        await response.body?.cancel();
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
        await response.body?.cancel();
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
    return fail(networkProblem(error));
  }
}
