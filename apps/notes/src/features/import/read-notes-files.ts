import type { SkippedItem } from "@soroi/ui";
import { MAX_FILE_BYTES } from "~/features/files/file-limits";
import { MAX_PAGES } from "~/features/import/import-input";

const MB = 1024 * 1024;
const MAX_ZIP_BYTES = 200 * MB;
// Everything a zip unpacks to, together.
const MAX_UNPACKED_BYTES = 500 * MB;
const MAX_PAGE_BYTES = MB;

const IMAGE_MIME = new Map([
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["gif", "image/gif"],
  ["webp", "image/webp"],
  ["avif", "image/avif"],
]);

export type NotePage = {
  path: string;
  // The file name without its ending and without Notion's id.
  name: string;
  importId: string;
  text: string;
  modifiedAt: Date | null;
};

export type NotesFiles = {
  pages: NotePage[];
  images: Map<string, File>;
  skipped: SkippedItem[];
};

type Source = {
  path: string;
  modifiedAt: Date | null;
  bytes: () => Promise<Uint8Array<ArrayBuffer>>;
};

const endingOf = (path: string) =>
  /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? "";
const isPage = (path: string) => ["md", "markdown"].includes(endingOf(path));

// Paths only name things here, nothing is written to a disk. A path that leaves the zip is still
// refused, so a link can never reach a file under another name.
function cleanPath(raw: string) {
  const parts = raw
    .replaceAll("\\", "/")
    .replaceAll("\0", "")
    .normalize("NFC")
    .split("/");
  if (parts[0] === "" || /^[a-z]:$/i.test(parts[0]!) || parts.includes(".."))
    return null;
  return parts.filter((part) => part !== "" && part !== ".").join("/");
}

// Settings of the note app and of the operating system.
const isHidden = (path: string) =>
  path.split("/").some((part) => part.startsWith(".") || part === "__MACOSX");

const NOTION_ID = /[ -]([0-9a-f]{32})$/;

/** Reads picked Markdown files, a picked folder or a zip. Throws with a message when there is nothing to use. */
export async function readNotesFiles(files: File[]): Promise<NotesFiles> {
  const skipped: SkippedItem[] = [];
  const sources = new Map<string, Source>();
  let unpacked = 0;
  let pageCount = 0;

  // The clean path when the file is worth reading, or null.
  function admit(raw: string, size: number, inZip: boolean) {
    const path = cleanPath(raw);
    const ending = path === null ? "" : endingOf(path);
    if (path !== null && (path === "" || isHidden(path))) return null;
    const page = path !== null && isPage(path);
    const image = IMAGE_MIME.has(ending);
    const reason =
      path === null
        ? "its path leaves the zip"
        : !page && !image && !(inZip && ending === "zip")
          ? ending === "csv"
            ? "a table. Its rows come in when they are pages"
            : "not a Markdown page or an image"
          : page && size > MAX_PAGE_BYTES
            ? "bigger than 1 MB"
            : image && size > MAX_FILE_BYTES
              ? "bigger than 10 MB"
              : sources.has(path)
                ? "is there twice"
                : page && pageCount >= MAX_PAGES
                  ? `over ${MAX_PAGES} pages`
                  : inZip && unpacked + size > MAX_UNPACKED_BYTES
                    ? "over 500 MB in one zip"
                    : null;
    if (reason) {
      skipped.push({ name: path ?? raw, reason });
      return null;
    }
    if (page) pageCount++;
    if (inZip) unpacked += size;
    return path;
  }

  async function openZip(bytes: Uint8Array<ArrayBuffer>, nested: boolean) {
    const inner: Uint8Array<ArrayBuffer>[] = [];
    const entries = await unzipFiles(bytes, (name, size) => {
      if (nested && endingOf(name) === "zip") return null;
      return admit(name, size, true);
    });
    for (const [path, data] of entries) {
      if (endingOf(path) === "zip") inner.push(data);
      else
        sources.set(path, {
          path,
          modifiedAt: null,
          bytes: () => Promise.resolve(data),
        });
    }
    // Notion puts a big export as Part-1.zip, Part-2.zip inside one zip.
    for (const part of inner) await openZip(part, true);
  }

  let root = "";
  for (const file of files) {
    if (endingOf(file.name) === "zip" && !file.webkitRelativePath) {
      if (file.size > MAX_ZIP_BYTES)
        throw new Error("The zip is bigger than 200 MB.");
      // "vault (2).zip" and "vault-2026-12-01.zip" are the same notes as "vault.zip".
      root = file.name
        .replace(/\.zip$/i, "")
        .replace(/[\s_-]*(\(\d+\)|\d[\d_.:T-]*)$/, "");
      try {
        await openZip(new Uint8Array(await file.arrayBuffer()), false);
      } catch {
        throw new Error(
          "The zip could not be opened. It may be damaged or locked with a password.",
        );
      }
    } else {
      const path = admit(
        file.webkitRelativePath || file.name,
        file.size,
        false,
      );
      if (path)
        sources.set(path, {
          path,
          modifiedAt: new Date(file.lastModified),
          bytes: async () => new Uint8Array(await file.arrayBuffer()),
        });
    }
  }

  // One folder around everything is the vault. Its name keeps two vaults with a README.md apart.
  const tops = new Set([...sources.keys()].map((path) => path.split("/")[0]!));
  const [top] = tops;
  const wrapped =
    tops.size === 1 && [...sources.keys()].every((path) => path.includes("/"));
  if (wrapped && top) root = top;

  const pages: NotePage[] = [];
  const images = new Map<string, File>();
  const decoder = new TextDecoder();
  for (const source of sources.values()) {
    const path = wrapped ? source.path.slice(top!.length + 1) : source.path;
    const mime = IMAGE_MIME.get(endingOf(path));
    const fileName = path.split("/").at(-1)!;
    if (mime) {
      images.set(
        path,
        new File([await source.bytes()], fileName, { type: mime }),
      );
      continue;
    }
    const text = decoder.decode(await source.bytes());
    // A UTF-16 or a binary file. Postgres takes no NUL characters.
    if (text.includes("\0")) {
      skipped.push({ name: path, reason: "not a UTF-8 text file" });
      continue;
    }
    const stem = fileName.replace(/\.[^.]+$/, "");
    const notionId = NOTION_ID.exec(stem)?.[1];
    pages.push({
      path,
      name: stem.replace(NOTION_ID, ""),
      importId: notionId ? `notion:${notionId}` : `files:${root}/${path}`,
      text,
      modifiedAt: source.modifiedAt,
    });
  }
  if (pages.length === 0)
    throw new Error("There are no Markdown pages (.md) in what you picked.");
  return { pages, images, skipped };
}

// `admit` sees the size the zip states before a file unpacks. fflate writes at most that many bytes,
// so a zip bomb cannot get past the limits.
async function unzipFiles(
  bytes: Uint8Array<ArrayBuffer>,
  admit: (name: string, size: number) => string | null,
) {
  const { unzip } = await import("fflate");
  const paths = new Map<string, string>();
  const data = await new Promise<Record<string, Uint8Array>>(
    (resolve, reject) =>
      unzip(
        bytes,
        {
          filter: ({ name, size, originalSize }) => {
            if (name.endsWith("/")) return false;
            const path = admit(name, Math.max(size, originalSize));
            if (path !== null) paths.set(name, path);
            return path !== null;
          },
        },
        (error, files) => (error ? reject(error) : resolve(files)),
      ),
  );
  return [...paths].flatMap(([name, path]) => {
    const file = data[name];
    return file ? [[path, file as Uint8Array<ArrayBuffer>] as const] : [];
  });
}
