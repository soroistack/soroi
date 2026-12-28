import type { AttachItem, AttachListing } from "@soroi/suite";
import type { AttachLimits } from "./attach-limits";
import { use } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "../buttons/Button";
import { AttachRow } from "./AttachRow";
import { attachProblem } from "./attach-limits";

const CRUMB =
  "hover:text-fg max-w-48 cursor-pointer truncate transition-colors duration-150 last:text-fg last:font-medium";

export function AttachList({
  listing,
  searching,
  limits,
  picked,
  onOpen,
  onPick,
  onRetry,
}: {
  listing: Promise<AttachListing | { error: string }>;
  searching: boolean;
  limits: AttachLimits;
  picked: AttachItem[];
  /** A folder's id, or null for the top. */
  onOpen: (folder: string | null) => void;
  onPick: (item: AttachItem) => void;
  onRetry: () => void;
}) {
  const loaded = use(listing);
  if ("error" in loaded)
    return (
      <div className="flex flex-col items-start gap-3 px-2.5 py-2 text-sm">
        <p role="alert">{loaded.error}</p>
        <Button size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  const empty = loaded.groups.every((group) => group.items.length === 0);
  return (
    <div className="flex flex-col gap-4">
      {loaded.crumbs.length > 0 ? (
        <nav aria-label="Folder" className="text-fg-muted flex flex-wrap items-center gap-1 px-2.5 text-sm">
          <button type="button" className={CRUMB} onClick={() => onOpen(null)}>
            All files
          </button>
          {loaded.crumbs.map((crumb) => (
            <span key={crumb.id} className="flex min-w-0 items-center gap-1">
              <ChevronRight aria-hidden className="text-fg-subtle size-3.5 shrink-0" />
              <button type="button" className={CRUMB} onClick={() => onOpen(crumb.id)}>
                {crumb.name}
              </button>
            </span>
          ))}
        </nav>
      ) : null}
      {empty ? (
        <p className="text-fg-subtle px-2.5 text-sm">
          {searching
            ? "No file or folder has this name."
            : loaded.crumbs.length > 0
              ? "This folder is empty."
              : "You have no files in this workspace of Soroi Files yet."}
        </p>
      ) : null}
      {loaded.groups.map((group) => (
        <section key={group.title ?? "items"} className="flex flex-col gap-0.5">
          {group.title ? <h3 className="text-fg-subtle text-caption px-2.5 pb-1">{group.title}</h3> : null}
          {group.items.map((item) => (
            <AttachRow
              key={item.id}
              item={item}
              problem={attachProblem(item, limits)}
              picked={picked.some((other) => other.id === item.id)}
              onOpen={() => onOpen(item.id)}
              onPick={() => onPick(item)}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
