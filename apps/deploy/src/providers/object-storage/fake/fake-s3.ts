// An in-memory S3 server that answers like Hetzner Object Storage: one bucket list per location,
// path-style requests and SigV4 checks. For development (`pnpm s3:fake`) and tests. Never in production.
import type { IncomingMessage, ServerResponse } from "node:http";
import { signRequest } from "~/providers/object-storage/s3";

export const FAKE_S3_ACCESS_KEY = "dokkr-dev-access";
export const FAKE_S3_SECRET_KEY = "dokkr-dev-secret-key";

interface FakeObject {
  body: Buffer;
  lastModified: string;
}

interface FakeBucket {
  location: string;
  createdAt: string;
  objects: Map<string, FakeObject>;
}

function xmlEscape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function errorXml(code: string) {
  return `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code></Error>`;
}

export function createFakeS3(
  options: {
    accessKey?: string;
    secretKey?: string;
    // Names some other project owns. Creating them answers BucketAlreadyExists.
    takenNames?: string[];
    // Locations without room. Creating a bucket there answers 507 InsufficientCapacity.
    fullLocations?: string[];
    now?: () => Date;
  } = {},
) {
  const accessKey = options.accessKey ?? FAKE_S3_ACCESS_KEY;
  const secretKey = options.secretKey ?? FAKE_S3_SECRET_KEY;
  const taken = new Set(options.takenNames ?? []);
  const full = new Set(options.fullLocations ?? []);
  const now = options.now ?? (() => new Date());
  const buckets = new Map<string, FakeBucket>();

  function verify(
    request: {
      method: string;
      host: string;
      path: string;
      query: Record<string, string>;
      headers: Record<string, string | undefined>;
      body: Buffer;
    },
    bucket: string,
    key: string | undefined,
  ): { ok: true; region: string } | { ok: false; code: string } {
    const auth = request.headers.authorization ?? "";
    const match =
      /^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request,/.exec(
        auth,
      );
    if (!match) return { ok: false, code: "AccessDenied" };
    const [, givenKey = "", , region = ""] = match;
    if (givenKey !== accessKey)
      return { ok: false, code: "InvalidAccessKeyId" };
    const date = request.headers["x-amz-date"] ?? "";
    const parsed = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(date);
    if (!parsed) return { ok: false, code: "AccessDenied" };
    const [, y, mo, d, h, mi, s] = parsed;
    const signed = signRequest(
      {
        endpoint: `http://${request.host}`,
        region,
        accessKey,
        secretKey,
        uriStyle: "path",
      },
      {
        method: request.method,
        bucket,
        key,
        query: request.query,
        body: request.body,
        now: new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`),
      },
    );
    return signed.headers.authorization === auth
      ? { ok: true, region }
      : { ok: false, code: "SignatureDoesNotMatch" };
  }

  // Answers one request. Path-style only: /, /<bucket>, /<bucket>/<key>.
  function handle(request: {
    method: string;
    host: string;
    path: string;
    query: Record<string, string>;
    headers: Record<string, string | undefined>;
    body: Buffer;
  }): { status: number; body: string | Buffer } {
    const [rawBucket = "", ...rest] = request.path
      .replace(/^\//, "")
      .split("/");
    const bucketName = decodeURIComponent(rawBucket);
    const key =
      rest.length > 0 ? decodeURIComponent(rest.join("/")) : undefined;
    const checked = verify(request, bucketName, key);
    if (!checked.ok) return { status: 403, body: errorXml(checked.code) };
    const region = checked.region;

    if (bucketName === "") {
      if (request.method !== "GET") {
        return { status: 405, body: errorXml("MethodNotAllowed") };
      }
      const listed = [...buckets.entries()]
        .filter(([, bucket]) => bucket.location === region)
        .map(
          ([name, bucket]) =>
            `<Bucket><Name>${xmlEscape(name)}</Name><CreationDate>${bucket.createdAt}</CreationDate></Bucket>`,
        )
        .join("");
      return {
        status: 200,
        body: `<?xml version="1.0" encoding="UTF-8"?><ListAllMyBucketsResult><Owner><ID>fake</ID></Owner><Buckets>${listed}</Buckets></ListAllMyBucketsResult>`,
      };
    }

    const bucket = buckets.get(bucketName);
    if (key === undefined) {
      if (request.method === "PUT") {
        if (bucket)
          return { status: 409, body: errorXml("BucketAlreadyOwnedByYou") };
        if (taken.has(bucketName)) {
          return { status: 409, body: errorXml("BucketAlreadyExists") };
        }
        if (full.has(region))
          return { status: 507, body: errorXml("InsufficientCapacity") };
        buckets.set(bucketName, {
          location: region,
          createdAt: now().toISOString(),
          objects: new Map(),
        });
        return { status: 200, body: "" };
      }
      if (!bucket || bucket.location !== region) {
        return { status: 404, body: errorXml("NoSuchBucket") };
      }
      if (request.method === "DELETE") {
        if (bucket.objects.size > 0) {
          return { status: 409, body: errorXml("BucketNotEmpty") };
        }
        buckets.delete(bucketName);
        return { status: 204, body: "" };
      }
      if (request.method === "GET") {
        const prefix = request.query.prefix ?? "";
        const max = Number(request.query["max-keys"] ?? 1000);
        const keys = [...bucket.objects.keys()]
          .filter((name) => name.startsWith(prefix))
          .sort()
          .slice(0, max);
        const contents = keys
          .map((name) => `<Contents><Key>${xmlEscape(name)}</Key></Contents>`)
          .join("");
        return {
          status: 200,
          body: `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>${xmlEscape(bucketName)}</Name><KeyCount>${keys.length}</KeyCount><IsTruncated>false</IsTruncated>${contents}</ListBucketResult>`,
        };
      }
      return { status: 405, body: errorXml("MethodNotAllowed") };
    }

    if (!bucket || bucket.location !== region) {
      return { status: 404, body: errorXml("NoSuchBucket") };
    }
    if (request.method === "PUT") {
      bucket.objects.set(key, {
        body: request.body,
        lastModified: now().toISOString(),
      });
      return { status: 200, body: "" };
    }
    const object = bucket.objects.get(key);
    if (request.method === "GET") {
      return object
        ? { status: 200, body: object.body }
        : { status: 404, body: errorXml("NoSuchKey") };
    }
    if (request.method === "DELETE") {
      bucket.objects.delete(key);
      return { status: 204, body: "" };
    }
    return { status: 405, body: errorXml("MethodNotAllowed") };
  }

  // A node:http listener.
  function listener(incoming: IncomingMessage, outgoing: ServerResponse) {
    const chunks: Buffer[] = [];
    incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
    incoming.on("end", () => {
      const url = new URL(incoming.url ?? "/", "http://fake");
      const headers: Record<string, string | undefined> = {};
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (typeof value === "string") headers[name] = value;
      }
      const reply = handle({
        method: incoming.method ?? "GET",
        host: incoming.headers.host ?? "",
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        headers,
        body: Buffer.concat(chunks),
      });
      outgoing.writeHead(reply.status, { "Content-Type": "application/xml" });
      outgoing.end(reply.body);
    });
  }

  return {
    handle,
    listener,
    // For tests: what the fake holds.
    bucketsIn: (location: string) =>
      [...buckets.entries()]
        .filter(([, bucket]) => bucket.location === location)
        .map(([name]) => name),
    putObject: (bucketName: string, key: string, body = "x") => {
      const bucket = buckets.get(bucketName);
      if (!bucket) throw new Error(`No bucket ${bucketName}.`);
      bucket.objects.set(key, {
        body: Buffer.from(body),
        lastModified: now().toISOString(),
      });
    },
  };
}

export type FakeS3 = ReturnType<typeof createFakeS3>;
