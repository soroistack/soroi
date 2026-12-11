import { Button, ConfirmButton, PageHeader } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FileIcon } from "~/features/browser/components/FileIcon";
import { formatBytes } from "~/features/nodes/file-types";
import { useTRPC } from "~/platform/trpc-client";

const TRASH_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

function daysLeft(trashedAt: Date, now: Date) {
  return Math.max(
    0,
    TRASH_DAYS - Math.floor((now.getTime() - trashedAt.getTime()) / DAY),
  );
}

export function TrashPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.nodes.trash.queryOptions());
  const options = {
    onSuccess: () => queryClient.invalidateQueries(trpc.nodes.pathFilter()),
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const restore = useMutation(trpc.nodes.restore.mutationOptions(options));
  const remove = useMutation(trpc.nodes.deleteForever.mutationOptions(options));
  const empty = useMutation(trpc.nodes.emptyTrash.mutationOptions(options));
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader
        title="Trash"
        description={`Files wait here ${TRASH_DAYS} days, then they are deleted for good. They still count toward the workspace storage.`}
        actions={
          data.items.length > 0 ? (
            <ConfirmButton
              variant="secondary"
              disabled={empty.isPending}
              confirmLabel="Delete everything for good"
              onConfirm={() => empty.mutate()}
            >
              <Trash2 />
              Empty trash
            </ConfirmButton>
          ) : null
        }
      />
      {data.items.length === 0 ? (
        <div className="bg-surface/60 rounded-panel px-6 py-8">
          <p className="font-medium">The trash is empty</p>
        </div>
      ) : (
        <ul className="flex flex-col">
          {data.items.map((item) => (
            <li
              key={item.id}
              className="rounded-control hover:bg-raised/50 flex items-center gap-3 px-3 py-2 transition-colors"
            >
              <FileIcon kind={item.kind} mime={item.mime} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">
                  {item.name}
                </span>
                <span className="text-fg-subtle text-caption">
                  {daysLeft(item.trashedAt, data.now)} days left
                  {item.kind === "file" ? ` · ${formatBytes(item.size)}` : ""}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={restore.isPending}
                onClick={() => restore.mutate({ ids: [item.id] })}
              >
                <RotateCcw />
                Restore
              </Button>
              <ConfirmButton
                size="sm"
                variant="ghost"
                disabled={remove.isPending}
                confirmLabel="Delete for good"
                onConfirm={() => remove.mutate({ ids: [item.id] })}
              >
                <Trash2 />
                Delete
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
