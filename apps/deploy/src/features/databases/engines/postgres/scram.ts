import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";

const ITERATIONS = 4096;

// Builds the SCRAM-SHA-256 verifier Postgres stores (RFC 5802, RFC 7677).
// The agent sends this to Postgres instead of the password, so the password never reaches SQL or logs.
// Dokkr generates ASCII passwords, so SASLprep normalization does not change them.
export function scramSha256Verifier(
  password: string,
  options: { salt?: Buffer; iterations?: number } = {},
) {
  if (!/^[\x21-\x7e]+$/.test(password)) {
    throw new Error("Passwords must be printable ASCII without spaces.");
  }
  const salt = options.salt ?? randomBytes(16);
  const iterations = options.iterations ?? ITERATIONS;
  const salted = pbkdf2Sync(password, salt, iterations, 32, "sha256");
  const clientKey = createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = createHash("sha256").update(clientKey).digest();
  const serverKey = createHmac("sha256", salted).update("Server Key").digest();
  return `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`;
}

// 32 random bytes as base64url: 43 characters, safe in connection strings.
export function generatePassword() {
  return randomBytes(32).toString("base64url");
}
