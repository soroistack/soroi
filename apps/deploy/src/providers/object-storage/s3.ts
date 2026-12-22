// A small S3 client for Object Storage: list, delete and create buckets, signed with AWS Signature V4.
// Dokkr uses it to purge a deleted database's backup prefix and to manage app buckets.
import { createHash, createHmac } from "node:crypto";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";

export interface S3Config {
  // e.g. "https://fsn1.your-objectstorage.com" or "https://minio:9000".
  endpoint: string;
  region: string;
  accessKey: string;
  secretKey: string;
  uriStyle: "host" | "path";
  // Only for MinIO with a self-signed certificate in tests.
  verifyTls?: boolean;
}

interface S3Response {
  status: number;
  body: string;
  bytes: Buffer;
}

function sha256Hex(data: string | Buffer) {
  return createHash("sha256").update(data).digest("hex");
}

function hmac(key: Buffer | string, data: string) {
  return createHmac("sha256", key).update(data).digest();
}

// RFC 3986 encoding, as SigV4 expects. Slashes stay in object keys.
function encode(value: string, keepSlash = false) {
  const encoded = encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return keepSlash ? encoded.replaceAll("%2F", "/") : encoded;
}

function amzDate(now: Date) {
  return now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

export function signRequest(
  config: S3Config,
  input: {
    method: string;
    bucket: string;
    key?: string;
    query?: Record<string, string>;
    body?: string | Buffer;
    now?: Date;
  },
) {
  const base = new URL(config.endpoint);
  // An empty bucket addresses the service itself, as ListBuckets does.
  const hostStyle = config.uriStyle === "host" && input.bucket !== "";
  const host = hostStyle ? `${input.bucket}.${base.host}` : base.host;
  const path = hostStyle
    ? `/${encode(input.key ?? "", true)}`
    : input.bucket === ""
      ? "/"
      : `/${encode(input.bucket)}${input.key === undefined ? "" : `/${encode(input.key, true)}`}`;
  const query = Object.entries(input.query ?? {})
    .map(([key, value]) => [encode(key), encode(value)] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const now = input.now ?? new Date();
  const date = amzDate(now);
  const day = date.slice(0, 8);
  const payloadHash = sha256Hex(input.body ?? "");
  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": date,
  };
  const signedHeaders = Object.keys(headers).sort().join(";");
  const canonical = [
    input.method,
    path,
    query,
    ...Object.keys(headers)
      .sort()
      .map((name) => `${name}:${headers[name]}`),
    "",
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = `${day}/${config.region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", date, scope, sha256Hex(canonical)].join(
    "\n",
  );
  const key = hmac(
    hmac(hmac(hmac(`AWS4${config.secretKey}`, day), config.region), "s3"),
    "aws4_request",
  );
  const signature = createHmac("sha256", key).update(toSign).digest("hex");
  const signed: { url: string; headers: Record<string, string> } = {
    url: `${base.protocol}//${host}${path}${query ? `?${query}` : ""}`,
    headers: {
      ...headers,
      authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
  return signed;
}

// A presigned URL (SigV4 query auth). Whoever holds it can do this one request until it expires,
// and nothing else. Dokkr hands these to app servers, so the storage key never leaves Dokkr.
export function presignUrl(
  config: S3Config,
  input: {
    method: "GET" | "PUT";
    bucket: string;
    key: string;
    expiresSeconds: number;
    now?: Date;
  },
) {
  const base = new URL(config.endpoint);
  const host =
    config.uriStyle === "host" ? `${input.bucket}.${base.host}` : base.host;
  const path =
    config.uriStyle === "host"
      ? `/${encode(input.key, true)}`
      : `/${encode(input.bucket)}/${encode(input.key, true)}`;
  const date = amzDate(input.now ?? new Date());
  const day = date.slice(0, 8);
  const scope = `${day}/${config.region}/s3/aws4_request`;
  const params: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKey}/${scope}`,
    "X-Amz-Date": date,
    "X-Amz-Expires": String(input.expiresSeconds),
    "X-Amz-SignedHeaders": "host",
  };
  const query = Object.entries(params)
    .map(([key, value]) => [encode(key), encode(value)] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const canonical = [
    input.method,
    path,
    query,
    `host:${host}`,
    "",
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", date, scope, sha256Hex(canonical)].join(
    "\n",
  );
  const key = hmac(
    hmac(hmac(hmac(`AWS4${config.secretKey}`, day), config.region), "s3"),
    "aws4_request",
  );
  const signature = createHmac("sha256", key).update(toSign).digest("hex");
  return `${base.protocol}//${host}${path}?${query}&X-Amz-Signature=${signature}`;
}

function send(
  config: S3Config,
  signed: { url: string; headers: Record<string, string> },
  method: string,
  body?: string | Buffer,
) {
  // Plain http only reaches a local fake or MinIO in development and tests.
  const request = signed.url.startsWith("http://") ? httpRequest : httpsRequest;
  return new Promise<S3Response>((resolve, reject) => {
    const req = request(
      signed.url,
      {
        method,
        headers: body
          ? { ...signed.headers, "content-length": Buffer.byteLength(body) }
          : signed.headers,
        rejectUnauthorized: config.verifyTls ?? true,
        timeout: 60_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
            bytes: Buffer.concat(chunks),
          }),
        );
      },
    );
    req.on("timeout", () => req.destroy(new Error("S3 request timed out.")));
    req.on("error", reject);
    req.end(body);
  });
}

function decodeXml(text: string) {
  return text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function errorCode(response: S3Response) {
  return /<Code>([^<]+)<\/Code>/.exec(response.body)?.[1] ?? "unknown";
}

function fail(what: string, response: S3Response): never {
  throw new Error(
    `S3 ${what} failed with ${response.status} (${errorCode(response)}).`,
  );
}

// Parses a ListAllMyBucketsResult.
export function parseBucketList(xml: string) {
  const buckets: { name: string; createdAt: string | null }[] = [];
  for (const match of xml.matchAll(/<Bucket>([\s\S]*?)<\/Bucket>/g)) {
    const inner = match[1] ?? "";
    const name = /<Name>([^<]*)<\/Name>/.exec(inner)?.[1];
    if (name === undefined) continue;
    const created = /<CreationDate>([^<]*)<\/CreationDate>/.exec(inner)?.[1];
    buckets.push({ name: decodeXml(name), createdAt: created ?? null });
  }
  return buckets;
}

export function createS3Client(config: S3Config) {
  async function call(input: {
    method: string;
    bucket: string;
    key?: string;
    query?: Record<string, string>;
    body?: string | Buffer;
  }) {
    return send(config, signRequest(config, input), input.method, input.body);
  }

  async function listKeys(bucket: string, prefix: string) {
    const keys: string[] = [];
    let token: string | null = null;
    do {
      const response = await call({
        method: "GET",
        bucket,
        query: {
          "list-type": "2",
          prefix,
          ...(token ? { "continuation-token": token } : {}),
        },
      });
      if (response.status !== 200) fail("list", response);
      for (const match of response.body.matchAll(/<Key>([^<]*)<\/Key>/g)) {
        if (match[1] !== undefined) keys.push(decodeXml(match[1]));
      }
      const truncated = response.body.includes(
        "<IsTruncated>true</IsTruncated>",
      );
      const next =
        /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(
          response.body,
        )?.[1];
      token = truncated && next ? decodeXml(next) : null;
    } while (token);
    return keys;
  }

  return {
    listKeys,
    async getObject(bucket: string, key: string) {
      const response = await call({ method: "GET", bucket, key });
      if (response.status !== 200) fail("get", response);
      return response.bytes;
    },
    async putObject(bucket: string, key: string, body: string | Buffer) {
      const response = await call({ method: "PUT", bucket, key, body });
      if (response.status !== 200) fail("put", response);
    },
    async deleteObject(bucket: string, key: string) {
      const response = await call({ method: "DELETE", bucket, key });
      if (
        response.status !== 204 &&
        response.status !== 200 &&
        response.status !== 404
      ) {
        fail("delete", response);
      }
    },
    // Deletes every object under the prefix. Returns how many it deleted.
    async deletePrefix(bucket: string, prefix: string) {
      if (!prefix.endsWith("/") || prefix.length < 3) {
        throw new Error("Refusing to delete a prefix that is not a directory.");
      }
      const keys = await listKeys(bucket, prefix);
      for (const key of keys) {
        const response = await call({ method: "DELETE", bucket, key });
        if (
          response.status !== 204 &&
          response.status !== 200 &&
          response.status !== 404
        ) {
          fail("delete", response);
        }
      }
      return keys.length;
    },
    async createBucket(bucket: string) {
      const response = await call({ method: "PUT", bucket });
      if (response.status !== 200 && response.status !== 409)
        fail("create bucket", response);
    },
    // Unlike createBucket, says when the name exists already: in these keys' project ("owned") or elsewhere ("taken").
    async createNewBucket(
      bucket: string,
    ): Promise<
      { ok: true } | { ok: false; reason: "owned" | "taken" | "full" }
    > {
      const response = await call({ method: "PUT", bucket });
      if (response.status === 200) return { ok: true };
      const code = errorCode(response);
      if (code === "BucketAlreadyOwnedByYou")
        return { ok: false, reason: "owned" };
      if (code === "BucketAlreadyExists") return { ok: false, reason: "taken" };
      // The location has no room for new buckets. It passes; another location works now.
      if (code === "InsufficientCapacity") return { ok: false, reason: "full" };
      fail("create bucket", response);
    },
    async deleteBucket(
      bucket: string,
    ): Promise<{ ok: true } | { ok: false; reason: "not_empty" | "missing" }> {
      const response = await call({ method: "DELETE", bucket });
      if (response.status === 204 || response.status === 200)
        return { ok: true };
      const code = errorCode(response);
      if (code === "BucketNotEmpty") return { ok: false, reason: "not_empty" };
      if (code === "NoSuchBucket") return { ok: false, reason: "missing" };
      fail("delete bucket", response);
    },
    async listBuckets() {
      const response = await call({ method: "GET", bucket: "" });
      if (response.status !== 200) fail("list buckets", response);
      return parseBucketList(response.body);
    },
    // Null when the bucket does not exist.
    async hasObjects(bucket: string) {
      const response = await call({
        method: "GET",
        bucket,
        query: { "list-type": "2", "max-keys": "1" },
      });
      if (response.status === 404 && errorCode(response) === "NoSuchBucket") {
        return null;
      }
      if (response.status !== 200) fail("list", response);
      return response.body.includes("<Key>");
    },
  };
}

export type S3Client = ReturnType<typeof createS3Client>;
