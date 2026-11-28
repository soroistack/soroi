import { Link } from "~/ui/Link";

const item =
  "flex h-7 items-center rounded-chip px-2.5 text-caption transition-colors";

// Switches between the commit list and the graph. It sits inside a segmented control container.
export function ViewToggle({
  view,
  listHref,
  graphHref,
}: {
  view: "list" | "graph";
  listHref: string;
  graphHref: string;
}) {
  const cls = (v: string) =>
    `${item} ${view === v ? "bg-surface text-fg font-medium shadow-sm" : "text-fg-muted hover:text-fg"}`;
  return (
    <>
      <Link
        href={listHref}
        aria-current={view === "list" ? "page" : undefined}
        className={cls("list")}
      >
        List
      </Link>
      <Link
        href={graphHref}
        aria-current={view === "graph" ? "page" : undefined}
        className={cls("graph")}
      >
        Graph
      </Link>
    </>
  );
}
