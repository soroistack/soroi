// Where imported 2FA codes go: matching login items, or new ones. Web, phone and Authenticator share it.

import type { ImportedCode } from "./otp-import";
import { parseOtp } from "./totp";
import type { ItemData, ItemField } from "./vault";

export const otpField = (data: ItemData) =>
  data.fields.find((field) => field.type === "totp");

/** The same for two links with one key, even when the names differ. */
export const otpKey = (otp: string) => parseOtp(otp)?.secret.join(",") ?? otp;

/** The login item that already holds this code. */
export function itemWithCode<T extends { data: ItemData }>(
  code: ImportedCode,
  items: T[],
) {
  return items.find(({ data }) => {
    const held = otpField(data)?.value;
    return held !== undefined && otpKey(held) === otpKey(code.otp);
  });
}

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

function hosts(urls: string[]) {
  return urls.flatMap((url) => {
    try {
      return [new URL(url).hostname.replace(/^www\./, "")];
    } catch {
      return [];
    }
  });
}

/**
 * The login item a code most likely belongs to: the issuer names the item or its site,
 * and the account matches the username when both are set. Never an item with a code: a wrong
 * match would replace a code the person still needs.
 */
export function matchItem(
  code: ImportedCode,
  items: { id: string; data: ItemData }[],
) {
  const issuer = squash(code.issuer || code.name || "");
  const account = code.account.trim().toLowerCase();
  if (!issuer) return null;
  const scored = items.flatMap(({ id, data }) => {
    if (data.kind !== "login" || otpField(data)?.value) return [];
    const name = squash(data.name);
    const sites = hosts(data.urls);
    const codeSites = hosts(code.urls ?? []);
    const named =
      (name && (name.includes(issuer) || issuer.includes(name))) ||
      sites.some(
        (host) =>
          squash(host.split(".").slice(-2, -1)[0] ?? "") === issuer ||
          codeSites.includes(host),
      );
    if (!named) return [];
    const username = data.username.trim().toLowerCase();
    if (account && username && account !== username) return [];
    return [{ id, score: account && username === account ? 2 : 1 }];
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.id ?? null;
}

export function newOtpField(value: string): ItemField {
  return { id: "totp", label: "One-time code", type: "totp", value };
}

/** Puts the code on an item and keeps every other field. */
export function withCode(data: ItemData, otp: string): ItemData {
  const fields = data.fields.filter((field) => field.type !== "totp");
  return { ...data, fields: [...fields, newOtpField(otp)] };
}

export function itemFromCode(code: ImportedCode): ItemData {
  const fields: ItemField[] = [];
  if (code.password) {
    fields.push({
      id: "password",
      label: "Password",
      type: "secret",
      value: code.password,
    });
  }
  fields.push(newOtpField(code.otp));
  return {
    kind: "login",
    name: code.name || code.issuer || code.account || "2FA code",
    urls: code.urls ?? [],
    username: code.username || code.account,
    fields,
    notes: "",
    tags: [],
  };
}
