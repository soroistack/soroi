import { useSyncExternalStore } from "react";
import { cn } from "@soroi/ui";
import { Check, CircleAlert, X } from "lucide-react";
import { formatBytes } from "~/features/nodes/file-types";
import {
  clearFinished,
  noUploadTasks,
  subscribeUploads,
  uploadTasks,
} from "~/features/uploads/upload-queue";

// Bottom right while uploads run. It stays after them until closed, so failures stay readable.
export function UploadTray() {
  const tasks = useSyncExternalStore(
    subscribeUploads,
    uploadTasks,
    noUploadTasks,
  );
  if (tasks.length === 0) return null;
  const running = tasks.filter(
    (task) => task.status === "waiting" || task.status === "uploading",
  ).length;
  const failed = tasks.filter((task) => task.status === "failed").length;
  const total = tasks.reduce((sum, task) => sum + task.size, 0);
  const loaded = tasks.reduce((sum, task) => sum + task.loaded, 0);
  return (
    <section
      aria-label="Uploads"
      className="bg-surface shadow-menu rounded-panel fixed right-4 bottom-4 z-40 flex w-96 max-w-[calc(100vw-2rem)] flex-col overflow-hidden"
    >
      <header className="bg-raised/50 flex items-center gap-3 px-4 py-3">
        <span className="flex-1 text-sm font-medium">
          {running > 0
            ? `Uploading ${running} of ${tasks.length}`
            : failed > 0
              ? `${failed} of ${tasks.length} failed`
              : `${tasks.length} uploaded`}
        </span>
        {running > 0 ? (
          <span className="text-fg-muted text-caption tabular-nums">
            {formatBytes(loaded)} of {formatBytes(total)}
          </span>
        ) : (
          <button
            type="button"
            aria-label="Close"
            onClick={clearFinished}
            className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-7 cursor-pointer place-items-center"
          >
            <X className="size-4" />
          </button>
        )}
      </header>
      <ul className="flex max-h-64 flex-col overflow-y-auto py-1">
        {tasks.map((task) => (
          <li key={task.id} className="flex flex-col gap-1 px-4 py-1.5">
            <span className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{task.name}</span>
              {task.status === "done" ? (
                <Check className="text-add size-4 shrink-0" />
              ) : task.status === "failed" ? (
                <CircleAlert className="text-danger size-4 shrink-0" />
              ) : (
                <span className="text-fg-subtle text-caption tabular-nums">
                  {task.size > 0
                    ? Math.floor((task.loaded / task.size) * 100)
                    : 0}
                  %
                </span>
              )}
            </span>
            {task.status === "failed" ? (
              <span className="text-danger text-caption">{task.error}</span>
            ) : task.status !== "done" ? (
              <span className="bg-raised h-1 overflow-hidden rounded-full">
                <span
                  className={cn(
                    "bg-accent block h-full rounded-full transition-[width]",
                    task.status === "waiting" && "opacity-40",
                  )}
                  style={{
                    width: `${task.size > 0 ? (task.loaded / task.size) * 100 : 0}%`,
                  }}
                />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
