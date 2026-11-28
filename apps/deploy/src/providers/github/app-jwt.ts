import { createSign } from "node:crypto";

function base64url(value: string | Buffer) {
  return Buffer.from(value).toString("base64url");
}

// A GitHub App JWT (RS256). GitHub accepts at most 10 minutes of validity.
// iat is 60 s in the past to allow for clock drift, as GitHub recommends.
export function createAppJwt(input: {
  appId: string;
  privateKey: string;
  nowMs: number;
}) {
  const now = Math.floor(input.nowMs / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({ iat: now - 60, exp: now + 9 * 60, iss: input.appId }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  const signature = signer.sign(normalizePem(input.privateKey));
  return `${header}.${payload}.${base64url(signature)}`;
}

// Env files often hold the PEM with literal "\n" sequences.
function normalizePem(pem: string) {
  return pem.includes("\\n") ? pem.replaceAll("\\n", "\n") : pem;
}
