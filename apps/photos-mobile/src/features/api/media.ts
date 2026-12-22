import type { ImageSource } from "expo-image";
import type { MediaVariant } from "~/features/api/types";
import { currentAccount } from "~/features/account/session";
import { authHeaders } from "~/features/api/client";

export function mediaUrl(id: string, variant: MediaVariant) {
  return `${currentAccount()?.base ?? ""}/media/${id}/${variant}`;
}

export function mediaHeaders(): Record<string, string> {
  const account = currentAccount();
  return account ? authHeaders(account) : {};
}

/** A source for expo-image. A file never changes after upload, so the id is the cache key. */
export function mediaSource(id: string, variant: MediaVariant): ImageSource {
  return {
    uri: mediaUrl(id, variant),
    headers: mediaHeaders(),
    cacheKey: `${id}/${variant}`,
  };
}
