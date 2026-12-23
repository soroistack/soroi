import { useMemo } from "react";
import { appLogos } from "@soroi/suite";
import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { createEvaluator } from "~/features/formulas/evaluate";
import { SharedGrid } from "~/features/shares/components/SharedGrid";
import { bookOf } from "~/features/workbooks/book";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/v/$shareId");

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

// What anyone with the public link sees: every tab, values only, no editing.
export function SharedSheet() {
  const { shareId } = route.useParams();
  const { tab = 0 } = route.useSearch();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.workbooks.shared.queryOptions({ shareId }),
  );
  const index = Math.min(tab, data.tabs.length - 1);
  const evaluator = useMemo(
    () => createEvaluator(bookOf(data.tabs)),
    [data.tabs],
  );
  const values = useMemo(() => evaluator.tabValues(index), [evaluator, index]);
  const current = data.tabs[index]!;

  return (
    <div className="bg-canvas flex h-dvh flex-col">
      <div className="border-line flex shrink-0 items-center gap-3 border-b px-4 py-2.5">
        <a
          href="https://soroi.dev"
          className="text-fg-subtle hover:text-fg text-caption flex shrink-0 items-center gap-2"
        >
          <img src={appLogos.sheets} alt="" className="size-5 rounded" />
          Soroi Sheets
        </a>
        <h1 className="truncate font-medium">{data.title}</h1>
        <span className="text-fg-subtle text-caption ml-auto hidden shrink-0 sm:inline">
          Read only · Updated {dateFormat.format(data.updatedAt)}
        </span>
      </div>
      <SharedGrid
        cells={current.cells}
        colWidths={current.colWidths}
        values={values}
      />
      {data.tabs.length > 1 ? (
        <nav className="border-line bg-surface flex shrink-0 gap-1 overflow-x-auto border-t px-2 py-1">
          {data.tabs.map((item, at) => (
            <Link
              key={item.name}
              from="/v/$shareId"
              search={{ tab: at }}
              replace
              className={cn(
                "rounded-chip text-fg-muted hover:bg-raised hover:text-fg shrink-0 px-3 py-1 text-sm",
                at === index && "bg-raised text-fg font-medium",
              )}
            >
              {item.name}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
