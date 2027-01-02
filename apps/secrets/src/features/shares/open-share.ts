import type { ItemData } from "@soroi/secrets-crypto";
import {
  contexts,
  fromB64url,
  fromUtf8,
  openSym,
  sealSym,
  toB64url,
} from "@soroi/secrets-crypto";

// Runs in the browser of the member who shares. The key goes only into the link's #fragment.
export function sealShare(data: ItemData) {
  const shareId = toB64url(crypto.getRandomValues(new Uint8Array(16)));
  const key = crypto.getRandomValues(new Uint8Array(32));
  return {
    shareId,
    key: toB64url(key),
    sealed: sealSym(
      key,
      // Where an import found the item says something about its older password.
      JSON.stringify({ ...data, imported: undefined }),
      contexts.share(shareId),
    ),
  };
}

// Runs in the browser that opens the link.
export function openShare(sealed: string, key: string, shareId: string) {
  return JSON.parse(
    fromUtf8(openSym(fromB64url(key), sealed, contexts.share(shareId))),
  ) as ItemData;
}
