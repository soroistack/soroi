import type { ItemData, ItemField } from "@soroi/secrets-crypto";
import type { SkippedItem } from "@soroi/ui";
import { newOtpField, normalizeOtp } from "@soroi/secrets-crypto";
import { readCsv } from "@soroi/suite/csv";
import { plural } from "@soroi/ui";
import { ITEM_KINDS } from "~/features/items/item-kinds";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_ROWS = 10_000;
// A sealed item can hold 200 000 characters of base64.
const MAX_ITEM_BYTES = 120_000;

// `importId` stays the same in every export of the other app, also after a password change there.
export type PasswordRow = { importId: string; data: ItemData };

export type PasswordFile = {
  rows: PasswordRow[];
  notes: string[];
  skipped: SkippedItem[];
};

// Bitwarden, 1Password, LastPass, Chrome, Edge, Firefox, Safari, Dashlane, KeePassXC and Proton Pass.
const COLUMNS = {
  name: ["name", "title"],
  url: ["login_uri", "url", "website"],
  username: ["login_username", "username"],
  email: ["email"],
  password: ["login_password", "password"],
  otp: ["login_totp", "otpauth", "one-time password", "totp", "otpurl"],
  notes: ["notes", "note", "extra"],
  custom: ["fields"],
  type: ["type"],
  guid: ["guid"],
  folder: ["folder", "collections", "grouping", "group", "category", "tags"],
};
type Column = keyof typeof COLUMNS;

// Says nothing a person would miss.
const IGNORED =
  /^(favou?rite|fav|reprompt|archived|vault|icon|httprealm|formactionorigin|time.*|.*time|created.*|(last )?modified.*)$/;
const LINK = /^(https?|androidapp|android|iosapp):\/\//i;
const HOST = /^[\w-]+(\.[\w-]+)+([:/?#]|$)/;

function readLinks(text: string) {
  const links: string[] = [];
  const others: string[] = [];
  // Bitwarden puts several links in one cell, with a comma between them.
  for (const part of text.split(/[,\n](?=\s*[a-z][\w+.-]*:\/\/)/i)) {
    const link = part.trim();
    if (!link || /^https?:\/\/$/i.test(link)) continue;
    if (LINK.test(link)) links.push(link);
    else if (HOST.test(link)) links.push(`https://${link}`);
    else others.push(link);
  }
  return { links, others };
}

function hostOf(link: string | undefined) {
  try {
    return link ? new URL(link).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

/** Reads the CSV export of a password manager. Its errors and notes never hold a value of the file. */
export function readPasswordsCsv(text: string): PasswordFile {
  const { headers, rows } = readCsv(text);
  const names = headers.map((header) => header.toLowerCase());
  const at = Object.fromEntries(
    Object.entries(COLUMNS).map(([column, options]) => [
      column,
      options.map((name) => names.indexOf(name)).find((index) => index >= 0) ??
        -1,
    ]),
  ) as Record<Column, number>;
  if (at.password < 0)
    throw new Error(
      "This file has no password column. Choose the CSV file your password manager exported.",
    );
  if (rows.length > MAX_ROWS)
    throw new Error(`The file has more than ${MAX_ROWS} rows. Split it first.`);

  const used = new Set(Object.values(at));
  const leftOut = headers.filter(
    (_, index) =>
      !used.has(index) &&
      !IGNORED.test(names[index]!) &&
      rows.some((row) => row[index]?.trim()),
  );

  const found: PasswordRow[] = [];
  const skipped: SkippedItem[] = [];
  const seen = new Set<string>();
  const ids = new Map<string, number>();
  let badCodes = 0;

  for (const row of rows) {
    const cell = (column: Column) => (row[at[column]] ?? "").trim();
    // LastPass marks a secure note with this link.
    const isLastPassNote = cell("url") === "http://sn";
    const { links, others } = isLastPassNote
      ? { links: [], others: [] }
      : readLinks(cell("url"));
    const username = cell("username") || cell("email");
    // Spaces at the ends of a password count.
    const password = row[at.password] ?? "";
    const otp = cell("otp");
    const extras = [
      cell("custom"),
      cell("email") && cell("email") !== username
        ? `Email: ${cell("email")}`
        : "",
      ...others.map((other) => `Website: ${other}`),
    ].filter(Boolean);
    const notes = [cell("notes"), ...extras].filter(Boolean).join("\n\n");
    const isNote =
      isLastPassNote ||
      cell("type").toLowerCase() === "note" ||
      (!password && !username && !otp && links.length === 0);
    const name =
      cell("name") ||
      hostOf(links[0]) ||
      username ||
      (isNote ? "Note" : "Login");
    if (!password && !username && !otp && !notes) {
      skipped.push({ name, reason: "it has no username, password or notes" });
      continue;
    }

    const fields: ItemField[] = [];
    if (isNote)
      fields.push({
        id: ITEM_KINDS.note.field.id,
        label: ITEM_KINDS.note.field.label,
        type: ITEM_KINDS.note.field.type,
        value: [password, notes].filter(Boolean).join("\n\n"),
      });
    else {
      fields.push({
        id: ITEM_KINDS.login.field.id,
        label: ITEM_KINDS.login.field.label,
        type: ITEM_KINDS.login.field.type,
        value: password,
      });
      const code = otp
        ? normalizeOtp(otp, { issuer: name, account: username })
        : null;
      if (code) fields.push(newOtpField(code));
      else if (otp) badCodes++;
    }
    const data: ItemData = {
      kind: isNote ? "note" : "login",
      name,
      urls: links,
      username: isNote ? "" : username,
      fields,
      notes: isNote ? "" : notes,
      tags: cell("folder")
        .split(/[,;]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    };
    const json = JSON.stringify(data);
    if (new Blob([json]).size > MAX_ITEM_BYTES) {
      skipped.push({ name, reason: "it is too long for one item" });
      continue;
    }
    if (seen.has(json)) {
      skipped.push({ name, reason: "it is in the file twice" });
      continue;
    }
    seen.add(json);
    // Only Firefox has an id for each login. For the others the name, site and username make one.
    const key =
      cell("guid") || JSON.stringify([name, links[0] ?? "", username]);
    const repeat = (ids.get(key) ?? 0) + 1;
    ids.set(key, repeat);
    found.push({ importId: repeat === 1 ? key : `${key}#${repeat}`, data });
  }

  const notes = [
    badCodes > 0 &&
      `${plural(badCodes, "2FA code")} could not be read. Those logins come in without it.`,
    leftOut.length > 0 && `Stays out: ${leftOut.join(", ")}.`,
  ].filter((note) => typeof note === "string");
  return { rows: found, notes, skipped };
}
