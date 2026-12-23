import { KDF_PARAMS, kdf, utf8 } from "@soroi/secrets-crypto";
import { fromBase64, toBase64 } from "~/features/crypto/base64";

import { secretsNative } from "../../../modules/secrets-native";

/** True when Argon2id runs natively. The JS fallback takes about a minute on a phone. */
export const fastKdf = secretsNative !== null;

/**
 * k1 of the spec: Argon2id over the NFKC master password, with the spec's settings.
 * Natively it takes about a second. Expo Go, the web and tests use the package's JS version.
 */
export async function deriveK1(masterPassword: string, salt: Uint8Array) {
  if (!secretsNative) return kdf(masterPassword, salt);
  const password = utf8(masterPassword.normalize("NFKC"));
  const out = await secretsNative.argon2id(
    toBase64(password),
    toBase64(salt),
    KDF_PARAMS.m,
    KDF_PARAMS.t,
    KDF_PARAMS.p,
    KDF_PARAMS.dkLen,
  );
  password.fill(0);
  return fromBase64(out);
}
