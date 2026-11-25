import { readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import { type Highlighter, createHighlighter } from "shiki";
import type { Plugin } from "vite";

const DOCS_DIR = fileURLToPath(new URL("../../docs/", import.meta.url));
const SNIPPETS_DIR = fileURLToPath(new URL("./src/snippets/", import.meta.url));

const MODULES = ["virtual:docs-index", "virtual:docs-content", "virtual:snippets"] as const;
const resolved = (id: string) => `\0${id}`;

export type Heading = { id: string; text: string; depth: number };

type Page = {
  slug: string;
  title: string;
  description: string;
  raw: string;
  body: string;
  html: string;
  headings: Heading[];
};

let highlighter: Promise<Highlighter> | undefined;

function getHighlighter() {
  highlighter ??= createHighlighter({
    themes: ["github-light-default", "github-dark-default"],
    langs: ["ts", "tsx", "sh", "sql", "json"],
  });
  return highlighter;
}

function highlight(h: Highlighter, code: string, lang: string) {
  const known = h.getLoadedLanguages().includes(lang);
  return h.codeToHtml(code, {
    lang: known ? lang : "text",
    themes: { light: "github-light-default", dark: "github-dark-default" },
    defaultColor: false,
  });
}

function codeBlock(h: Highlighter, code: string, lang: string) {
  return `<div class="code-block"><button type="button" class="code-copy" data-copy-code aria-label="Copy code">Copy</button>${highlight(h, code, lang)}</div>`;
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function plainText(markdown: string) {
  return markdown.replace(/[`*_]/g, "");
}

function slugify(text: string) {
  return plainText(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function readPage(file: string) {
  const raw = readFileSync(join(DOCS_DIR, file), "utf8").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(raw);
  const meta: Record<string, string> = {};
  for (const line of match?.[1].split("\n") ?? []) {
    const colon = line.indexOf(":");
    if (colon > 0) meta[line.slice(0, colon).trim()] = line.slice(colon + 1).trim().replace(/^["']|["']$/g, "");
  }
  return {
    slug: file.replace(/^\d+-/, "").replace(/\.md$/, ""),
    title: meta.title ?? file,
    description: meta.description ?? "",
    raw,
    body: raw.slice(match?.[0].length ?? 0).trimStart(),
  };
}

function renderMarkdown(h: Highlighter, markdown: string) {
  const headings: Heading[] = [];
  const used = new Map<string, number>();
  const marked = new Marked({ gfm: true });

  marked.use({
    renderer: {
      heading({ tokens, depth, text }) {
        const inner = this.parser.parseInline(tokens);
        if (depth === 1) return `<h1>${inner}</h1>\n`;
        const base = slugify(text) || "section";
        const count = used.get(base) ?? 0;
        used.set(base, count + 1);
        const id = count ? `${base}-${count}` : base;
        if (depth <= 3) headings.push({ id, text: plainText(text), depth });
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}">${inner}</a></h${depth}>\n`;
      },
      code({ text, lang }) {
        return codeBlock(h, text, (lang ?? "text").split(/\s/)[0]);
      },
    },
  });

  const html = (marked.parse(markdown, { async: false }) as string)
    .replace(/<table>/g, '<div class="table-wrap"><table>')
    .replace(/<\/table>/g, "</table></div>");
  return { html, headings };
}

function docFiles() {
  return readdirSync(DOCS_DIR)
    .filter((file) => /^\d+-.+\.md$/.test(file))
    .sort();
}

function errorCodes(pages: { slug: string; body: string }[]) {
  const body = pages.find((p) => p.slug === "errors")?.body ?? "";
  return [...body.matchAll(/^\| `([a-z_]+)` \| (.+) \|$/gm)].map(([, code, when]) => ({ code, when }));
}

function brokenLinks(pages: { slug: string; body: string }[]) {
  const slugs = new Set(pages.map((p) => p.slug));
  const broken: string[] = [];
  for (const page of pages) {
    for (const [, target] of page.body.matchAll(/\]\((\/docs\/[^)#\s]+)/g)) {
      const slug = target.replace(/^\/docs\//, "").replace(/\.md$/, "");
      if (!slugs.has(slug)) broken.push(`${page.slug}: ${target}`);
    }
  }
  return broken;
}

export function docs(): Plugin {
  let isBuild = false;

  return {
    name: "auth-docs",
    enforce: "pre",
    configResolved(config) {
      isBuild = config.command === "build";
    },
    configureServer(server) {
      server.watcher.add(DOCS_DIR);
    },
    resolveId(id) {
      return (MODULES as readonly string[]).includes(id) ? resolved(id) : undefined;
    },
    async load(id) {
      if (!id.startsWith("\0virtual:")) return;
      const files = docFiles();
      for (const file of files) this.addWatchFile(join(DOCS_DIR, file));
      const pages = files.map(readPage);

      if (id === resolved("virtual:docs-index")) {
        const broken = brokenLinks(pages);
        if (broken.length) {
          const message = `Broken docs links:\n${broken.join("\n")}`;
          if (isBuild) this.error(message);
          else this.warn(message);
        }
        const index = pages.map(({ slug, title, description }) => ({ slug, title, description }));
        return [
          `export const docs = ${JSON.stringify(index)};`,
          `export const errorCodes = ${JSON.stringify(errorCodes(pages))};`,
        ].join("\n");
      }

      const h = await getHighlighter();

      if (id === resolved("virtual:docs-content")) {
        const content: Page[] = pages.map((page) => ({ ...page, ...renderMarkdown(h, page.body) }));
        return `export const pages = ${JSON.stringify(content)};`;
      }

      if (id === resolved("virtual:snippets")) {
        const snippets: Record<string, { file: string; html: string }> = {};
        for (const file of readdirSync(SNIPPETS_DIR).sort()) {
          const path = join(SNIPPETS_DIR, file);
          this.addWatchFile(path);
          const code = readFileSync(path, "utf8").trimEnd();
          const name = file.replace(/\.[^.]+$/, "");
          snippets[name] = { file: escapeHtml(file), html: highlight(h, code, extname(file).slice(1)) };
        }
        return `export const snippets = ${JSON.stringify(snippets)};`;
      }
    },
    hotUpdate({ file }) {
      if (!file.startsWith(DOCS_DIR) && !file.startsWith(SNIPPETS_DIR)) return;
      for (const id of MODULES) {
        const module = this.environment.moduleGraph.getModuleById(resolved(id));
        if (module) this.environment.moduleGraph.invalidateModule(module);
      }
      if (this.environment.name === "client") this.environment.hot.send({ type: "full-reload" });
      return [];
    },
  };
}
