import type { ImageSource } from "expo-image";
import type { MediaVariant } from "~/features/api/types";
import { currentAccount } from "~/features/account/session";
import { authHeaders } from "~/features/api/client";
import { privateHeaders } from "~/features/private/unlock";

export function mediaUrl(id: string, variant: MediaVariant) {
  return `${currentAccount()?.base ?? ""}/media/${id}/${variant}`;
}

/** Headers for `/media`: the token, and the unlock token for a Private item. */
export function mediaHeaders(locked = false): Record<string, string> {
  const account = currentAccount();
  if (!account) return {};
  return { ...authHeaders(account), ...(locked ? privateHeaders() : {}) };
}

/**
 * A source for expo-image. A file never changes after upload, so the id is the cache key.
 * Private items are not cached, so locking hides them again.
 */
export function mediaSource(
  id: string,
  variant: MediaVariant,
  locked = false,
): ImageSource {
  return {
    uri: mediaUrl(id, variant),
    headers: mediaHeaders(locked),
    cacheKey: locked ? undefined : `${id}/${variant}`,
  };
}
