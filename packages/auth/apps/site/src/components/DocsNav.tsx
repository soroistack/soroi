import { Link, useParams } from "@tanstack/react-router";
import { useRef } from "react";
import { docs } from "virtual:docs-index";

function PageLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {docs.map((page) => (
        <li key={page.slug}>
          <Link
            to="/docs/$slug"
            params={{ slug: page.slug }}
            onClick={onNavigate}
            className="block rounded-md px-3 py-1.5 text-sm text-muted hover:bg-surface hover:text-ink data-[status=active]:bg-surface data-[status=active]:font-medium data-[status=active]:text-ink"
          >
            {page.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function DocsNav() {
  const { slug } = useParams({ strict: false });
  const current = docs.find((page) => page.slug === slug);
  const details = useRef<HTMLDetailsElement>(null);

  return (
    <>
      <details ref={details} className="group -mx-4 border-b border-rule px-4 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm [&::-webkit-details-marker]:hidden">
          <span>
            <span className="text-muted">Docs: </span>
            <span className="font-medium">{current?.title ?? "All pages"}</span>
          </span>
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 text-muted transition-transform group-open:rotate-180">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <nav aria-label="Docs" className="pb-4">
          <PageLinks onNavigate={() => details.current?.removeAttribute("open")} />
        </nav>
      </details>
      <nav aria-label="Docs" className="docs-nav sticky top-14 hidden self-start overflow-y-auto py-10 lg:block">
        <PageLinks />
      </nav>
    </>
  );
}
