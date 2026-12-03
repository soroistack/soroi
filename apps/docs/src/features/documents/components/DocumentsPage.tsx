import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileText, Globe } from "lucide-react";
import { ImportDocxButton } from "~/features/documents/components/ImportDocxButton";
import { NewDocumentButton } from "~/features/documents/components/NewDocumentButton";
import { documentTitle } from "~/features/documents/document-cache";
import { pageSizes } from "~/features/documents/page-setup";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";

export function DocumentsPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.documents.list.queryOptions());
  const count = data.documents.length;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-10 sm:py-10">
      <PageHeader
        title="Documents"
        description={
          count === 0
            ? null
            : `${count} ${count === 1 ? "document" : "documents"}, newest edit first.`
        }
        actions={
          <div className="flex items-center gap-2">
            <ImportDocxButton />
            <NewDocumentButton />
          </div>
        }
      />
      {count === 0 ? (
        <div className="rounded-panel border-line-strong flex flex-col items-start gap-2 border border-dashed p-6">
          <p className="font-medium">Write your first document</p>
          <p className="text-fg-muted text-sm">
            Letters, offers, contracts and reports on real pages. Import a Word
            file to carry on where you left off. Every document saves as you
            type and downloads as .docx or PDF.
          </p>
        </div>
      ) : (
        <ul className="rounded-panel border-line bg-surface divide-line flex flex-col divide-y border">
          {data.documents.map((row) => (
            <li key={row.id}>
              <Link
                to="/d/$documentId"
                params={{ documentId: row.id }}
                className="group hover:bg-raised/40 flex items-start gap-4 px-5 py-4 transition-colors"
              >
                <FileText className="text-accent mt-0.5 size-4 shrink-0" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="group-hover:text-accent flex items-center gap-2 font-medium transition-colors">
                    <span className="truncate">{documentTitle(row.title)}</span>
                    {row.shared ? (
                      <Globe
                        aria-label="Shared"
                        className="text-accent/80 size-3.5 shrink-0"
                      />
                    ) : null}
                  </span>
                  <span className="text-fg-subtle truncate text-sm">
                    {row.excerpt.replace(/\s+/g, " ") || "Empty document"}
                  </span>
                </span>
                <span className="text-fg-subtle text-caption flex shrink-0 gap-3 pt-0.5 tabular-nums">
                  <span className="hidden sm:inline">
                    {pageSizes[row.pageSize].label}
                  </span>
                  {formatRelative(row.updatedAt, data.now)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
