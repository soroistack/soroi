import type { AttachItem } from "@soroi/suite";
import { Check, ChevronRight, File, FileImage, Folder } from "lucide-react";
import { cn } from "../class-names";

export function AttachRow({
  item,
  problem,
  picked,
  onOpen,
  onPick,
}: {
  item: AttachItem;
  problem: string | null;
  picked: boolean;
  onOpen: () => void;
  onPick: () => void;
}) {
  const folder = item.kind === "folder";
  const Icon = folder ? Folder : item.mime.startsWith("image/") ? FileImage : File;
  return (
    <button
      type="button"
      aria-pressed={folder ? undefined : picked}
      disabled={problem !== null}
      onClick={folder ? onOpen : onPick}
      className={cn(
        "rounded-control focus-visible:bg-raised flex min-h-11 w-full cursor-pointer items-center gap-3 px-2.5 py-1.5 text-left text-sm transition-colors duration-150 outline-none disabled:cursor-not-allowed disabled:opacity-50",
        picked ? "bg-accent/15" : "hover:not-disabled:bg-raised",
      )}
    >
      <Icon
        aria-hidden
        className={cn("size-4.5 shrink-0", folder ? "fill-accent/25 text-accent" : "text-fg-muted")}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{item.name}</span>
        {item.note ? <span className="text-fg-subtle text-caption truncate">{item.note}</span> : null}
      </span>
      <span className="text-fg-subtle text-caption shrink-0">{problem ?? item.sizeLabel}</span>
      {folder ? (
        <ChevronRight aria-hidden className="text-fg-subtle size-4 shrink-0" />
      ) : (
        <Check aria-hidden className={cn("text-accent size-4 shrink-0", !picked && "invisible")} />
      )}
    </button>
  );
}
