import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

const route = getRouteApi("/_app/p/$project/");

const chip =
  "rounded-chip text-caption px-2 py-1 text-fg-muted transition-colors hover:text-fg hover:bg-raised/70";
const chipActive = "bg-raised text-fg";

export function InboxToolbar({
  counts,
}: {
  counts: { new: number; regressed: number; resolved: number; ignored: number };
}) {
  const { project } = route.useParams();
  const search = route.useSearch();
  const navigate = useNavigate();
  const tab = search.tab ?? "inbox";
  const tabs = [
    {
      id: "inbox" as const,
      label: "Inbox",
      count: counts.new + counts.regressed,
    },
    { id: "resolved" as const, label: "Resolved", count: counts.resolved },
    { id: "ignored" as const, label: "Ignored", count: counts.ignored },
  ];

  return (
    <div className="border-line flex flex-wrap items-center gap-x-6 gap-y-3 border-b px-4 py-3 sm:px-8">
      <div className="flex items-center gap-1">
        {tabs.map((item) => (
          <Link
            key={item.id}
            to="/p/$project"
            params={{ project }}
            search={{
              ...search,
              tab: item.id === "inbox" ? undefined : item.id,
            }}
            className={cn(chip, "text-sm", tab === item.id && chipActive)}
          >
            {item.label}{" "}
            <span className="text-fg-subtle font-mono text-xs">
              {item.count}
            </span>
          </Link>
        ))}
      </div>
      <form
        className="relative ml-auto w-full sm:w-64"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("q");
          void navigate({
            to: "/p/$project",
            params: { project },
            search: {
              ...search,
              q: typeof value === "string" && value ? value : undefined,
            },
          });
        }}
      >
        <Search className="text-fg-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <input
          name="q"
          defaultValue={search.q}
          placeholder="Search errors"
          aria-label="Search errors"
          className={cn(inputClasses, "h-9 pl-9")}
        />
      </form>
    </div>
  );
}
