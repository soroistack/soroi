import { Link } from "@tanstack/react-router";
import { CornerUpLeft } from "lucide-react";
import { pageTitle } from "~/features/pages/page-cache";

export function Backlinks({
  pages,
}: {
  pages: { id: string; title: string }[];
}) {
  if (pages.length === 0) return null;
  return (
    <section className="border-line-strong mt-4 flex flex-col gap-3 border-t border-dashed pt-6">
      <h2 className="text-fg-muted flex items-center gap-2 text-sm font-medium">
        <CornerUpLeft className="text-accent size-4" />
        Linked from {pages.length} {pages.length === 1 ? "page" : "pages"}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {pages.map((row) => (
          <li key={row.id}>
            <Link
              to="/p/$pageId"
              params={{ pageId: row.id }}
              className="rounded-control border-line-strong bg-raised/60 hover:border-accent/50 hover:text-accent block border px-3 py-1.5 text-sm font-medium transition-colors"
            >
              {pageTitle(row.title)}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
