import { z } from "zod/v4";

// Shapes of the ciphertexts in packages/secrets-crypto/SPEC.md. The server checks only the shape.
export const b64 = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/, "Expected base64url.")
  .max(200);
export const symBox = z.string().startsWith("x1.").max(200_000);
export const sealedBox = z
  .string()
  .regex(/^s[12]\./, "Expected a sealed box.")
  .max(200_000);
// An ML-KEM-768 public key: 1184 bytes.
export const kemKey = z.string().regex(/^[A-Za-z0-9_-]{1579}$/);
