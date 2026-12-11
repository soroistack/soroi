import { createHash, createHmac } from "node:crypto";

export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  uriStyle: "host" | "path";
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

/**
 * Signs one object request with AWS Signature V4. The body is not hashed (UNSIGNED-PAYLOAD), so
 * an upload streams without a second pass. TLS protects the body on the way.
 */
export function signObjectRequest(
  config: S3Config,
  input: {
    method: "GET" | "PUT" | "DELETE" | "HEAD";
    key: string;
    headers?: Record<string, string>;
    now?: Date;
    // Tests pass AWS's example hash. Real calls stream the body unhashed.
    payloadHash?: string;
  },
) {
  const base = new URL(config.endpoint);
  const host =
    config.uriStyle === "host" ? `${config.bucket}.${base.host}` : base.host;
  const path =
    config.uriStyle === "host"
      ? `/${encode(input.key, true)}`
      : `/${encode(config.bucket)}/${encode(input.key, true)}`;
  const payloadHash = input.payloadHash ?? "UNSIGNED-PAYLOAD";
  const date = amzDate(input.now ?? new Date());
  const day = date.slice(0, 8);
  const headers: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(input.headers ?? {}).map(([name, value]) => [
        name.toLowerCase(),
        value,
      ]),
    ),
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": date,
  };
  const names = Object.keys(headers).sort();
  const canonical = [
    input.method,
    path,
    "",
    ...names.map((name) => `${name}:${headers[name]!.trim()}`),
    "",
    names.join(";"),
    payloadHash,
  ].join("\n");
  const scope = `${day}/${config.region}/s3/aws4_request`;
  const toSign = [
    "AWS4-HMAC-SHA256",
    date,
    scope,
    createHash("sha256").update(canonical).digest("hex"),
  ].join("\n");
  const key = hmac(
    hmac(hmac(hmac(`AWS4${config.secretAccessKey}`, day), config.region), "s3"),
    "aws4_request",
  );
  const signature = createHmac("sha256", key).update(toSign).digest("hex");
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`;
  return { url: `${base.protocol}//${host}${path}`, headers };
}
