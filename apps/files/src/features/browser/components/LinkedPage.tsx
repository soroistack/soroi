import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ExternalLink, FileText, Sheet } from "lucide-react";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";

// Docs and Sheets files of the workspace. They stay in their own app; a click opens them there.
export function LinkedPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.nodes.linked.queryOptions());
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader
        title="Docs and Sheets"
        description="Documents and spreadsheets of this workspace. They open in Soroi Docs and Soroi Sheets."
      />
      {data.items.length === 0 ? (
        <div className="bg-surface/60 rounded-panel px-6 py-8">
          <p className="font-medium">No documents or spreadsheets yet</p>
          <p className="text-fg-muted text-sm">
            What you write in Soroi Docs and Soroi Sheets shows up here.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col">
          {data.items.map((item) => (
            <li key={`${item.app}-${item.id}`}>
              <a
                href={item.url}
                className="group rounded-control hover:bg-raised/50 flex items-center gap-3 px-3 py-2.5 transition-colors"
              >
                {item.app === "docs" ? (
                  <FileText className="text-accent size-4.5 shrink-0" />
                ) : (
                  <Sheet className="text-add size-4.5 shrink-0" />
                )}
                <span className="group-hover:text-accent min-w-0 flex-1 truncate text-sm font-medium transition-colors">
                  {item.title}
                </span>
                <span className="text-fg-subtle text-caption hidden w-20 shrink-0 sm:block">
                  {item.app === "docs" ? "Docs" : "Sheets"}
                </span>
                <span className="text-fg-subtle text-caption w-24 shrink-0 tabular-nums">
                  {formatRelative(item.updatedAt, data.now)}
                </span>
                <ExternalLink className="text-fg-subtle size-3.5 shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
