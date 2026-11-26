import { pages } from "virtual:docs-content";
import { SITE_URL, SUMMARY } from "./site";

function absoluteLinks(markdown: string) {
  return markdown
    .replace(/\]\(\/docs\/([a-z0-9-]+)(#[^)\s]*)?\)/g, `](${SITE_URL}/docs/$1.md$2)`)
    .replace(/\]\(\//g, `](${SITE_URL}/`);
}

export function llmsTxt() {
  const list = pages.map((page) => `- [${page.title}](${SITE_URL}/docs/${page.slug}.md): ${page.description}`);
  return [
    "# @kaaarel/auth",
    "",
    `> ${SUMMARY}`,
    "",
    `All pages in one file: ${SITE_URL}/llms-full.txt`,
    "",
    "## Docs",
    "",
    ...list,
    "",
  ].join("\n");
}

export function llmsFullTxt() {
  const sections = pages.map((page) =>
    [`<!-- ${SITE_URL}/docs/${page.slug} -->`, "", absoluteLinks(page.body).trimEnd()].join("\n"),
  );
  return [`# @kaaarel/auth documentation`, "", `> ${SUMMARY}`, "", ...sections.map((s) => `---\n\n${s}\n`)].join("\n");
}

export function markdownPage(slug: string) {
  return pages.find((page) => page.slug === slug)?.raw;
}

export function textResponse(body: string, type: string, status = 200) {
  return new Response(body, {
    status,
    headers: { "content-type": `${type}; charset=utf-8`, "cache-control": "public, max-age=300" },
  });
}
