import type { Keys, Stored } from "@soroi/encryption";
import type { DocNode } from "~/features/pages/doc";
import {
  isSealed,
  openJson,
  openText,
  SealError,
  sealJson,
  sealText,
} from "@soroi/encryption";
import { docText } from "~/features/pages/doc";

const EXCERPT_LENGTH = 160;

export const sealTitle = (keys: Keys, id: string, title: string) =>
  sealText(keys, "notes.page.title", id, title);

export const openTitle = (
  keys: Keys,
  row: { id: string; title: Stored<string> },
) => openText(keys, "notes.page.title", row.id, row.title);

export const openDoc = (
  keys: Keys,
  row: { id: string; doc: Stored<DocNode> },
) => openJson(keys, "notes.page.doc", row.id, row.doc);

export const openPageText = (
  keys: Keys,
  row: { id: string; text: Stored<string> },
) => openText(keys, "notes.page.text", row.id, row.text);

/** The search text. The excerpt is a column only while the text is sealed: SQL cuts it from a plain text. */
export function sealPageText(keys: Keys, id: string, plain: string) {
  const text = sealText(keys, "notes.page.text", id, plain);
  const start = Array.from(plain.slice(0, EXCERPT_LENGTH * 2))
    .slice(0, EXCERPT_LENGTH)
    .join("");
  return {
    text,
    excerpt: isSealed(text)
      ? sealText(keys, "notes.page.excerpt", id, start)
      : null,
  };
}

/** The doc and the columns that come from it. */
export const sealDoc = (keys: Keys, id: string, doc: DocNode) => ({
  doc: sealJson(keys, "notes.page.doc", id, doc),
  ...sealPageText(keys, id, docText(doc)),
});

/** A row of a page list. One damaged page shows as unreadable and does not hide the others. */
export function openSummary<
  Row extends { id: string; title: Stored<string>; excerpt: Stored<string> },
>(
  keys: Keys,
  row: Row,
): Omit<Row, "title" | "excerpt"> & { title: string; excerpt: string } {
  try {
    return {
      ...row,
      title: openTitle(keys, row),
      excerpt: openText(keys, "notes.page.excerpt", row.id, row.excerpt),
    };
  } catch (error) {
    if (!(error instanceof SealError)) throw error;
    console.error(error.message);
    return { ...row, title: "This page cannot be read", excerpt: "" };
  }
}
