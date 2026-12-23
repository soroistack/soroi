import { z } from "zod/v4";

// Shapes of the ciphertexts in packages/secrets-crypto/SPEC.md. The server checks only the shape.
export const b64 = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/, "Expected base64url.")
  .max(200);
export const symBox = z.string().startsWith("x1.").max(200_000);
export const sealedBox = z.string().startsWith("s1.").max(200_000);
