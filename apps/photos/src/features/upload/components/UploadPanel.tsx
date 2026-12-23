import { useEffect, useState } from "react";
import { cn } from "@soroi/ui";
import { useRouter } from "@tanstack/react-router";
import {
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Copy,
  LoaderCircle,
  X,
} from "lucide-react";
import { UploadRow } from "~/features/upload/components/UploadRow";
import {
  closeUploads,
  onUploadsFinished,
  useUploads,
} from "~/features/upload/upload-store";

export function UploadPanel() {
  const router = useRouter();
  const { entries, open } = useUploads();
  const [expanded, setExpanded] = useState(false);

  // New photos change every list, so the page data loads again after a batch.
  useEffect(() => onUploadsFinished(() => void router.invalidate()), [router]);

  if (!open || entries.length === 0) return null;
  const done = entries.filter(
    (entry) => entry.status !== "waiting" && entry.status !== "uploading",
  );
  const failed = entries.filter((entry) => entry.status === "failed").length;
  const duplicates = entries.filter(
    (entry) => entry.status === "duplicate",
  ).length;
  const total = entries.reduce((sum, entry) => sum + entry.size, 0);
  const loaded = entries.reduce(
    (sum, entry) => sum + Math.min(entry.loaded, entry.size),
    0,
  );
  const busy = done.length < entries.length;
  const percent = total ? Math.round((loaded / total) * 100) : 100;

  return (
    <section
      aria-label="Uploads"
      className="rounded-panel border-line-strong bg-surface shadow-menu fixed right-4 bottom-4 z-40 flex w-90 max-w-[calc(100vw-2rem)] flex-col overflow-hidden border"
    >
      <div className="flex items-center gap-3 p-3.5">
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-full",
            failed ? "bg-danger/12 text-danger" : "bg-accent/15 text-accent",
          )}
        >
          {busy ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : failed ? (
            <CircleAlert className="size-4" />
          ) : (
            <Check className="size-4" />
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-sm font-medium">
            {busy
              ? `Uploading ${done.length + 1} of ${entries.length}`
              : `${entries.length - failed - duplicates} added`}
          </p>
          <p className="text-fg-subtle text-caption flex items-center gap-2">
            {busy ? `${percent}%` : null}
            {duplicates ? (
              <span className="inline-flex items-center gap-1">
                <Copy className="size-3" />
                {duplicates} already in your library
              </span>
            ) : null}
            {failed ? (
              <span className="text-danger">{failed} failed</span>
            ) : null}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-label={expanded ? "Hide files" : "Show files"}
          className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
        >
          {expanded ? (
            <ChevronDown className="size-4" />
          ) : (
            <ChevronUp className="size-4" />
          )}
        </button>
        {busy ? null : (
          <button
            type="button"
            onClick={closeUploads}
            aria-label="Close"
            className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <div className="bg-raised h-1">
        <div
          className="bg-accent h-full transition-[width] duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
      {expanded ? (
        <ul className="border-line max-h-72 overflow-y-auto border-t py-1">
          {entries.map((entry) => (
            <UploadRow key={entry.key} entry={entry} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
