import type { importView } from "~/features/imports/server/service";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PART_BYTES } from "~/features/imports/part-size";
import { isUploading } from "~/features/imports/upload-mbox";
import { useBox } from "~/features/mailbox/components/use-box";
import { useTRPC } from "~/platform/trpc-client";

const many = (count: number, word: string) =>
  `${count.toLocaleString("en-GB")} ${word}`;

export function ImportRow({ item }: { item: ReturnType<typeof importView> }) {
  const trpc = useTRPC();
  const box = useBox();
  const queryClient = useQueryClient();
  const cancel = useMutation(
    trpc.imports.cancel.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(trpc.imports.pathFilter()),
      onError: (error) => toast.error(error.message),
    }),
  );
  const paused = item.state === "uploading" && !isUploading(item.id);
  const share =
    item.state === "uploading"
      ? Math.min(1, (item.parts * PART_BYTES) / item.size)
      : item.readBytes / item.size;
  const percent = Math.floor(share * 100);
  const counts = [
    many(item.added, "added"),
    ...(item.duplicates > 0 ? [many(item.duplicates, "already here")] : []),
    ...(item.skipped > 0 ? [many(item.skipped, "left out, like drafts")] : []),
  ].join(", ");
  const status = {
    uploading: paused
      ? `Stopped at ${percent}%. Pick the same file to go on.`
      : `Uploading, ${percent}%`,
    running: `Reading, ${percent}%. ${counts}`,
    done: `Done. ${counts}`,
    failed: `Stopped. ${counts}. Import the file again to get the rest.`,
  }[item.state];
  return (
    <li className="flex items-center gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="truncate text-sm font-medium">{item.name}</span>
        {item.state === "uploading" || item.state === "running" ? (
          <span className="bg-raised block h-1.5 overflow-hidden rounded-full">
            <span
              className="bg-accent block h-full rounded-full transition-all"
              style={{ width: `${percent}%` }}
            />
          </span>
        ) : null}
        <span className="text-fg-muted text-sm">{status}</span>
      </div>
      {paused ? (
        <Button
          size="sm"
          variant="ghost"
          loading={cancel.isPending}
          onClick={() => cancel.mutate({ box, id: item.id })}
        >
          Remove
        </Button>
      ) : null}
    </li>
  );
}
