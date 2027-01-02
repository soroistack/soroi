import { createHash, createHmac } from "node:crypto";

function hmac(key: Buffer | string, data: string) {
  return createHmac("sha256", key).update(data).digest();
}

export const sha256 = (data: string) =>
  createHash("sha256").update(data).digest("hex");

/** The headers of one AWS request, signed with Signature V4. The URL has no query. */
export function signRequest(input: {
  method: string;
  url: string;
  body: string;
  service: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  headers: Record<string, string>;
  now?: Date;
}) {
  const url = new URL(input.url);
  const date = (input.now ?? new Date())
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  const day = date.slice(0, 8);
  const headers: Record<string, string> = {
    ...input.headers,
    host: url.host,
    "x-amz-date": date,
  };
  const names = Object.keys(headers).sort();
  const canonical = [
    input.method,
    url.pathname,
    "",
    ...names.map((name) => `${name}:${headers[name]!.trim()}`),
    "",
    names.join(";"),
    sha256(input.body),
  ].join("\n");
  const scope = `${day}/${input.region}/${input.service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", date, scope, sha256(canonical)].join(
    "\n",
  );
  const key = [input.region, input.service, "aws4_request"].reduce(
    hmac,
    hmac(`AWS4${input.secretAccessKey}`, day),
  );
  const signature = createHmac("sha256", key).update(toSign).digest("hex");
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`;
  return headers;
}
