import type { SheetSearch } from "~/features/translations/sheet-search";
import type { ProjectView } from "~/features/translations/translation-types";
import { useRef } from "react";
import { focusFindField, useFindShortcut } from "@soroi/ui";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, Search } from "lucide-react";
import { BranchSwitcher } from "~/features/branches/components/BranchSwitcher";
import { PasteRowsDialog } from "~/features/sync/components/PasteRowsDialog";
import { NewKeyDialog } from "~/features/translations/components/NewKeyDialog";
import { cn } from "~/ui/class-names";
import { Input } from "~/ui/Input";
import { inputClasses } from "~/ui/input-classes";

interface SheetToolbarProps {
  project: ProjectView;
  search: SheetSearch;
  matching: number;
  // Unsaved edits belong to the branch they were made on, so switching waits for a save.
  hasPending: boolean;
}

function filterValue(search: SheetSearch) {
  if (search.changed) return "changed";
  if (search.stale) return "stale";
  if (search.missing) return `missing:${search.missing}`;
  return "all";
}

export function SheetToolbar({
  project,
  search,
  matching,
  hasPending,
}: SheetToolbarProps) {
  const navigate = useNavigate({ from: "/p/$project/" });
  const searchBox = useRef<HTMLInputElement>(null);
  useFindShortcut(() => focusFindField(searchBox.current));
  const filtered = Boolean(
    search.q || search.missing || search.changed || search.stale,
  );

  function setFilter(value: string) {
    void navigate({
      search: (prev) => ({
        ...prev,
        missing: value.startsWith("missing:") ? value.slice(8) : undefined,
        changed: value === "changed" ? true : undefined,
        stale: value === "stale" ? true : undefined,
        limit: undefined,
      }),
    });
  }

  return (
    <div className="border-line flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2.5 sm:flex-nowrap sm:px-8">
      <div className="flex w-full min-w-0 gap-2 sm:contents">
        <BranchSwitcher
          slug={project.slug}
          branch={search.branch ?? null}
          disabled={hasPending}
        />
        <div className="relative min-w-0 flex-1 sm:order-2 sm:flex-none">
          <select
            aria-label="Show"
            value={filterValue(search)}
            onChange={(event) => setFilter(event.currentTarget.value)}
            className={cn(
              inputClasses,
              "h-9 cursor-pointer appearance-none pr-9 sm:w-auto",
            )}
          >
            <option value="all">All keys</option>
            {project.locales.map((locale) => {
              const missing =
                project.stats.keys - (project.stats.filled[locale.code] ?? 0);
              return (
                <option key={locale.code} value={`missing:${locale.code}`}>
                  Missing {locale.name} ({missing})
                </option>
              );
            })}
            {search.branch ? (
              <option value="changed">Changed on {search.branch}</option>
            ) : null}
            <option value="stale">
              May be out of sync ({project.stats.stale})
            </option>
          </select>
          <ChevronDown className="text-fg-subtle pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
        </div>
      </div>
      <form
        className="relative min-w-0 flex-1 sm:order-1 sm:max-w-80"
        action={(form) => {
          const q = String(form.get("q") ?? "").trim();
          void navigate({
            search: (prev) => ({
              ...prev,
              q: q || undefined,
              limit: undefined,
            }),
          });
        }}
      >
        <Search className="text-fg-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          ref={searchBox}
          key={search.q ?? ""}
          name="q"
          type="search"
          defaultValue={search.q}
          placeholder="Search keys and texts"
          aria-label="Search keys and texts"
          className="h-9 pl-9"
        />
      </form>
      <span className="text-caption text-fg-subtle hidden whitespace-nowrap sm:order-2 md:inline">
        {filtered
          ? `${matching} of ${project.stats.keys} keys`
          : `${project.stats.keys} keys`}
      </span>
      <div className="ml-auto flex gap-2 sm:order-2">
        <PasteRowsDialog project={project} branch={search.branch ?? null} />
        <NewKeyDialog project={project} branch={search.branch ?? null} />
      </div>
    </div>
  );
}
