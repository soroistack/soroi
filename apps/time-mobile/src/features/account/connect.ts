import type { Account } from "~/features/account/account";
import {
  CryptoDigestAlgorithm,
  CryptoEncoding,
  digestStringAsync,
  getRandomBytes,
} from "expo-crypto";
import { createURL } from "expo-linking";
import { openAuthSessionAsync } from "expo-web-browser";
import { TIME_URL } from "~/features/account/account";

// soroitime://connect in a build, exp://<host>/--/connect in Expo Go. The server accepts only these two forms.
const REDIRECT = createURL("connect");

function base64url(bytes: Uint8Array) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Signs in to Soroi in the system browser. The page sends back a one-time code, and only this app
 * holds the PKCE verifier that turns it into a token. Returns null when the person closes the browser.
 */
export async function connectToSoroi(): Promise<Account | null> {
  const verifier = base64url(getRandomBytes(48));
  const state = base64url(getRandomBytes(24));
  const digest = await digestStringAsync(
    CryptoDigestAlgorithm.SHA256,
    verifier,
    {
      encoding: CryptoEncoding.BASE64,
    },
  );
  const challenge = digest
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const url = `${TIME_URL}/mobile?challenge=${challenge}&state=${state}&redirect=${encodeURIComponent(REDIRECT)}`;
  const result = await openAuthSessionAsync(url, REDIRECT);
  if (result.type !== "success") return null;
  // React Native's URL has no full searchParams, so the query is read by hand.
  const query = new Map(
    (result.url.split("?")[1] ?? "")
      .split("&")
      .map(
        (pair) => pair.split("=").map(decodeURIComponent) as [string, string],
      ),
  );
  const code = query.get("code");
  if (query.get("state") !== state || !code) {
    throw new Error("Sign-in came back broken. Try again.");
  }
  const res = await fetch(`${TIME_URL}/api/mobile/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, verifier }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    token?: string;
    email?: string;
    workspace?: string;
    workspaceId?: string;
    error?: string;
  };
  if (!res.ok || !body.token || !body.workspaceId)
    throw new Error(body.error ?? "Sign-in failed. Try again.");
  return {
    base: TIME_URL,
    token: body.token,
    email: body.email ?? "",
    workspace: body.workspace ?? "",
    workspaceId: body.workspaceId,
  };
}
