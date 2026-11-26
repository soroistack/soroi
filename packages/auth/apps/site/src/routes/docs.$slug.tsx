import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import { CopyButton } from "~/components/CopyButton";
import { copyText } from "~/lib/clipboard";
import { getDoc } from "~/lib/docs";
import { SITE_URL } from "~/lib/site";

export const Route = createFileRoute("/docs/$slug")({
  loader: ({ params }) => getDoc({ data: params.slug }),
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.title} | @kaaarel/auth` },
          { name: "description", content: loaderData.description },
          { property: "og:title", content: `${loaderData.title} | @kaaarel/auth` },
          { property: "og:description", content: loaderData.description },
          { property: "og:url", content: `${SITE_URL}/docs/${loaderData.slug}` },
          { property: "og:type", content: "article" },
        ]
      : [],
    links: loaderData ? [{ rel: "alternate", type: "text/markdown", href: `/docs/${loaderData.slug}.md` }] : [],
  }),
  component: DocPage,
});

const INTERNAL_DOC = /^\/(docs\/[a-z0-9-]+|install)(#[\w-]*)?$/;

function DocPage() {
  const doc = Route.useLoaderData();
  const navigate = useNavigate();

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;

    const copy = target.closest<HTMLButtonElement>("[data-copy-code]");
    if (copy) {
      const code = copy.parentElement?.querySelector("pre")?.textContent ?? "";
      void copyText(code).then(() => {
        copy.textContent = "Copied";
        copy.dataset.copied = "";
        setTimeout(() => {
          copy.textContent = "Copy";
          delete copy.dataset.copied;
        }, 2000);
      });
      return;
    }

    const anchor = target.closest("a");
    const href = anchor?.getAttribute("href");
    const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (href && plainClick && INTERNAL_DOC.test(href)) {
      event.preventDefault();
      void navigate({ href });
    }
  }

  const sections = doc.headings.filter((heading) => heading.depth === 2);

  return (
    <div className="min-w-0 xl:grid xl:grid-cols-[minmax(0,1fr)_13rem] xl:gap-12">
      <main id="content" className="min-w-0 pt-8 pb-16 lg:pt-10">
        <div className="mb-6 flex flex-wrap items-center justify-end gap-2 text-sm">
          <CopyButton
            text={doc.raw}
            label="Copy page as Markdown"
            copiedLabel="Copied page"
            className="rounded-md border border-rule px-3 py-1.5 font-medium text-muted hover:bg-surface hover:text-ink"
          />
          <a
            href={`/docs/${doc.slug}.md`}
            className="rounded-md border border-rule px-3 py-1.5 font-medium text-muted hover:bg-surface hover:text-ink"
          >
            View .md
          </a>
        </div>

        {doc.slug === "install-with-ai" && (
          <aside className="mb-8 flex max-w-3xl flex-col gap-4 rounded-xl border border-accent bg-raised p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Build the prompt for your setup</p>
              <p className="mt-1 text-sm text-muted">
                Pick your framework, database, sign-in methods and modules. Copy the prompt or download it as install.md.
              </p>
            </div>
            <Link
              to="/install"
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-ink transition-transform duration-150 hover:brightness-95 active:scale-97"
            >
              Open the prompt builder
            </Link>
          </aside>
        )}

        <article className="doc max-w-3xl" onClick={handleClick} dangerouslySetInnerHTML={{ __html: doc.html }} />

        <nav aria-label="Previous and next page" className="mt-16 grid max-w-3xl gap-3 border-t border-rule pt-8 sm:grid-cols-2">
          {doc.prev ? (
            <Link
              to="/docs/$slug"
              params={{ slug: doc.prev.slug }}
              className="rounded-lg border border-rule px-4 py-3 hover:bg-surface"
            >
              <span className="block text-sm text-muted">Previous</span>
              <span className="font-medium">{doc.prev.title}</span>
            </Link>
          ) : (
            <span className="hidden sm:block" />
          )}
          {doc.next && (
            <Link
              to="/docs/$slug"
              params={{ slug: doc.next.slug }}
              className="rounded-lg border border-rule px-4 py-3 text-right hover:bg-surface"
            >
              <span className="block text-sm text-muted">Next</span>
              <span className="font-medium">{doc.next.title}</span>
            </Link>
          )}
        </nav>
      </main>

      {sections.length > 1 && (
        <aside className="hidden xl:block">
          <nav aria-label="On this page" className="docs-nav sticky top-14 overflow-y-auto py-10">
            <p className="mb-3 text-sm font-medium">On this page</p>
            <ul className="flex flex-col gap-2 border-l border-rule text-sm">
              {sections.map((heading) => (
                <li key={heading.id}>
                  <a href={`#${heading.id}`} className="-ml-px block border-l border-transparent pl-3 text-muted hover:border-ink hover:text-ink">
                    {heading.text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      )}
    </div>
  );
}
