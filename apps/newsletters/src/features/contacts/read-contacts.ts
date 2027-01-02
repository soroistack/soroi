import type { ImportRow } from "~/features/contacts/server/import";
import { readCsv } from "@soroi/suite/csv";
import { normalizeAddress } from "~/features/contacts/address";

const COLUMNS = {
  address: /mail|post|aadress/i,
  name: /name|nimi/i,
  tags: /tag|sil[dt]|group|grupp|list|segment/i,
  consentAt: /consent|agreed|nõusolek|opt.?in/i,
};
const MAX_ROWS = 50_000;

export function decodeCsv(bytes: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1257").decode(bytes);
  }
}

export function parseDate(value: string) {
  const local = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(value.trim());
  const iso = local
    ? `${local[3]}-${local[2]!.padStart(2, "0")}-${local[1]!.padStart(2, "0")}`
    : value.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) || date.getTime() > Date.now()
    ? null
    : date;
}

export const splitTags = (value: string) => [
  ...new Set(
    value
      .split(/[,;|]/)
      .map((item) => item.trim().slice(0, 40))
      .filter(Boolean),
  ),
];

export function readContacts(
  text: string,
  everybody: { agreed: boolean; tags: string },
) {
  const { headers, rows } = readCsv(text);
  if (rows.length > MAX_ROWS)
    throw new Error("One file takes at most 50,000 people. Split it in two.");
  const columnOf = (names: RegExp) =>
    headers.findIndex((header) => names.test(header));
  const columns = {
    address: columnOf(COLUMNS.address),
    name: columnOf(COLUMNS.name),
    tags: columnOf(COLUMNS.tags),
    consentAt: columnOf(COLUMNS.consentAt),
  };
  if (columns.address < 0)
    throw new Error(
      "No column is called E-mail. The first line must name the columns.",
    );
  const now = new Date();
  const people = new Map<string, ImportRow>();
  const skipped: { name: string; reason: string }[] = [];
  for (const row of rows) {
    const cell = (column: keyof typeof columns) =>
      row[columns[column]]?.trim() ?? "";
    const address = normalizeAddress(cell("address"));
    if (!address) {
      skipped.push({
        name: cell("address") || cell("name") || "Empty line",
        reason: "Not an e-mail address",
      });
      continue;
    }
    const earlier = people.get(address);
    people.set(address, {
      address,
      name: earlier?.name || cell("name").slice(0, 200),
      tags: [
        ...new Set([
          ...(earlier?.tags ?? []),
          ...splitTags(cell("tags")),
          ...splitTags(everybody.tags),
        ]),
      ].slice(0, 50),
      consentAt:
        earlier?.consentAt ??
        (columns.consentAt >= 0
          ? parseDate(cell("consentAt"))
          : everybody.agreed
            ? now
            : null),
    });
  }
  return { people: [...people.values()], skipped };
}
