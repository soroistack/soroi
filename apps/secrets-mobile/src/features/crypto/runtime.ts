import { getRandomValues } from "expo-crypto";

// Hermes has no Web Crypto. The noble libraries draw their random bytes from crypto.getRandomValues.
const scope = globalThis as { crypto?: Partial<Crypto> };
if (!scope.crypto?.getRandomValues) {
  scope.crypto = {
    ...scope.crypto,
    getRandomValues: getRandomValues as Crypto["getRandomValues"],
  };
}
