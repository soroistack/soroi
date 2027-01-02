import type { NotePage, NotesFiles } from "~/features/import/read-notes-files";
import type { DocNode } from "~/features/pages/doc";
import { plural } from "@soroi/ui";
import { TITLE_MAX } from "~/features/import/import-input";
import { readNote } from "~/features/import/note-markdown";
import { opensInEditor } from "~/features/import/page-schema";
import { markdownToDoc } from "~/features/pages/markdown";

export type KnownPage = { importId: string; id: string; edited: boolean };

export type PlannedPage = {
  id: string;
  isNew: boolean;
  importId: string;
  title: string;
  modifiedAt: Date | null;
  doc: DocNode;
};

// An image of the import in a doc, until it is uploaded and has a URL.
const LOCAL = "import:";
const MAX_DOC_LENGTH = 1_900_000;

const folderOf = (path: string) => path.split("/").slice(0, -1);

function decoded(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

// "../Reisid/Tartu.md" seen from a page. Null when it leaves the import.
function pathFrom(page: string, link: string) {
  const parts = link.startsWith("/") ? [] : folderOf(page);
  for (const part of link.split("/")) {
    if (part === "..") {
      if (parts.pop() === undefined) return null;
    } else if (part !== "" && part !== ".") parts.push(part);
  }
  return parts.join("/");
}

/** Finds a file by its path, seen from the page or from the top, or by its name alone, like Obsidian does. */
function fileFinder(paths: string[]) {
  const byPath = new Map(paths.map((path) => [path.toLowerCase(), path]));
  const byName = new Map<string, string>();
  for (const path of [...paths].sort(
    (a, b) => b.split("/").length - a.split("/").length,
  ))
    byName.set(path.split("/").at(-1)!.toLowerCase(), path);
  return (page: string, link: string, endings: string[]) => {
    const target = link.normalize("NFC");
    const near = pathFrom(page, target);
    for (const ending of endings) {
      const found =
        (near && byPath.get((near + ending).toLowerCase())) ??
        byPath.get((target + ending).toLowerCase()) ??
        (target.includes("/")
          ? undefined
          : byName.get((target + ending).toLowerCase()));
      if (found) return found;
    }
    return null;
  };
}

/** Turns the files into pages with their links resolved. Writes nothing. */
export function planPages(files: NotesFiles, known: KnownPage[]) {
  const before = new Map(known.map((page) => [page.importId, page]));
  const targets = new Map(
    files.pages.map((page) => [
      page.path,
      before.get(page.importId)?.id ?? crypto.randomUUID(),
    ]),
  );
  const byNotionId = new Map(
    files.pages.map((page) => [page.importId, targets.get(page.path)!]),
  );
  const findPage = fileFinder([...targets.keys()]);
  const findImage = fileFinder([...files.images.keys()]);
  const usedImages = new Set<string>();
  let lostLinks = 0;
  let lostImages = 0;
  let tables = 0;

  function pageOfLink(from: string, href: string) {
    const notion =
      /^https:\/\/(?:www\.)?notion\.(?:so|com)\/[^?#]*?([0-9a-f]{32})(?:[?#]|$)/.exec(
        href,
      )?.[1];
    if (notion) return byNotionId.get(`notion:${notion}`) ?? null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return null;
    const path = findPage(from, decoded(href.replace(/[?#].*$/, "")), [
      "",
      ".md",
    ]);
    return path ? (targets.get(path) ?? null) : null;
  }

  function resolved(node: DocNode, from: string): DocNode {
    if (node.type === "image") {
      const src = String(node.attrs?.src ?? "");
      if (/^https?:\/\//i.test(src)) return node;
      const path = findImage(from, decoded(src), [""]);
      if (path) {
        usedImages.add(path);
        return { ...node, attrs: { ...node.attrs, src: LOCAL + path } };
      }
      lostImages++;
      const alt = String(node.attrs?.alt ?? "") || "Image";
      return { type: "paragraph", content: [{ type: "text", text: alt }] };
    }
    if (!node.content) return node;
    const content: DocNode[] = [];
    for (const child of node.content) {
      const link = child.marks?.find((mark) => mark.type === "link");
      if (!link) {
        content.push(resolved(child, from));
        continue;
      }
      const href = String(link.attrs?.href ?? "");
      const id = pageOfLink(from, href);
      if (id) {
        const last = content.at(-1);
        // Bold words inside one link are nodes of their own.
        if (last?.type !== "pageLink" || last.attrs?.id !== id)
          content.push({ type: "pageLink", attrs: { id } });
      } else if (/^(https?:|mailto:)/i.test(href)) content.push(child);
      else {
        lostLinks++;
        content.push({
          ...child,
          marks: child.marks?.filter((mark) => mark !== link),
        });
      }
    }
    return { ...node, content };
  }

  function readPage(file: NotePage) {
    const note = readNote(
      file.name,
      file.text,
      file.importId.startsWith("notion:"),
    );
    const wikiLink = (ref: string) => {
      const target = ref.split(/[|#^]/)[0]!.replace(/\\$/, "").trim();
      const path = target && findPage(file.path, target, [".md", ""]);
      return path ? (targets.get(path) ?? null) : null;
    };
    const { doc: raw, missing } = markdownToDoc(note.markdown, wikiLink, true);
    lostLinks += missing.length;
    if (/^[ \t>]*\|?[ \t]*:?-{3,}:?[ \t]*\|/m.test(note.markdown)) tables++;
    const doc = resolved(raw, file.path);
    return { title: note.title, doc };
  }

  const pages: PlannedPage[] = [];
  const skipped = [...files.skipped];
  for (const file of files.pages) {
    const old = before.get(file.importId);
    if (old?.edited) {
      skipped.push({
        name: file.path,
        reason: "changed here after the last import, so it stays as it is",
      });
      continue;
    }
    let page;
    try {
      page = readPage(file);
    } catch {
      // Thousands of quotes or lists inside each other overflow the call stack.
      skipped.push({ name: file.path, reason: "could not be read" });
      continue;
    }
    let { doc } = page;
    if (!opensInEditor(doc))
      doc = {
        type: "doc",
        content: [
          { type: "codeBlock", content: [{ type: "text", text: file.text }] },
        ],
      };
    if (JSON.stringify(doc).length > MAX_DOC_LENGTH) {
      skipped.push({ name: file.path, reason: "too long for one page" });
      continue;
    }
    pages.push({
      id: targets.get(file.path)!,
      isNew: !old,
      importId: file.importId,
      title: page.title.slice(0, TITLE_MAX).trim(),
      modifiedAt: file.modifiedAt,
      doc,
    });
  }
  for (const path of files.images.keys())
    if (!usedImages.has(path))
      skipped.push({ name: path, reason: "no page shows it" });

  const notes: string[] = [];
  if (files.pages.some((page) => page.path.includes("/")))
    notes.push(
      "Notes has no folders. All pages come into one list, with their links.",
    );
  if (tables > 0)
    notes.push(`Tables come in as plain text, on ${plural(tables, "page")}.`);
  if (lostLinks > 0)
    notes.push(
      `${plural(lostLinks, "link")} to pages or files that are not in the import stay as plain text.`,
    );
  if (lostImages > 0)
    notes.push(
      `${plural(lostImages, "image")} not in the import or not a PNG, JPEG, GIF, WebP or AVIF. The page shows the name instead.`,
    );
  return { pages, images: usedImages.size, notes, skipped };
}

/** The paths of the images in a planned doc that still need an upload. */
export function localImages(node: DocNode): string[] {
  const src = node.type === "image" ? String(node.attrs?.src ?? "") : "";
  return [
    ...(src.startsWith(LOCAL) ? [src.slice(LOCAL.length)] : []),
    ...(node.content ?? []).flatMap(localImages),
  ];
}

/** Puts the uploaded URLs in. An image without one becomes its name. */
export function withImageUrls(
  node: DocNode,
  urls: Map<string, string>,
): DocNode {
  const src = node.type === "image" ? String(node.attrs?.src ?? "") : "";
  if (src.startsWith(LOCAL)) {
    const path = src.slice(LOCAL.length);
    const url = urls.get(path);
    return url
      ? { ...node, attrs: { ...node.attrs, src: url } }
      : { type: "paragraph", content: [{ type: "text", text: path }] };
  }
  return node.content
    ? {
        ...node,
        content: node.content.map((child) => withImageUrls(child, urls)),
      }
    : node;
}
