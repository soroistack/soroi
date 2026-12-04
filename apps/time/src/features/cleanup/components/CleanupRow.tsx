import type { CleanupItem } from "~/features/cleanup/server/service";
import { Button } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Check, Pencil } from "lucide-react";
import { toast } from "sonner";
import { problemLabels } from "~/features/cleanup/problems";
import { entryLength, formatHours } from "~/features/clock/duration";
import { formatDay, localDate, localTime } from "~/features/clock/zone";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { useMembers } from "~/features/members/components/use-members";
import { ProjectLabel } from "~/features/projects/components/ProjectLabel";
import { ProjectSelect } from "~/features/projects/components/ProjectSelect";
import { useTRPC } from "~/platform/trpc-client";

export function CleanupRow({
  item,
  now,
  timeZone,
  onEdit,
}: {
  item: CleanupItem;
  now: number;
  timeZone: string;
  onEdit: () => void;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { nameOf } = useMembers();
  const onError = (error: { message: string }) => toast.error(error.message);
  const update = useMutation(
    trpc.entries.update.mutationOptions({ onSuccess: refresh, onError }),
  );
  const check = useMutation(
    trpc.entries.setChecked.mutationOptions({ onSuccess: refresh, onError }),
  );
  return (
    <li className="flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-medium">{nameOf(item.userId)}</span>
          <span className="text-fg-muted">
            {formatDay(localDate(item.startedAt, timeZone))}
          </span>
          <span className="text-fg-muted font-mono text-xs tabular-nums">
            {localTime(item.startedAt, timeZone)} to{" "}
            {item.endedAt ? localTime(item.endedAt, timeZone) : "now"}
          </span>
          <span suppressHydrationWarning className="font-mono tabular-nums">
            {formatHours(entryLength(item, now))}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-fg-muted truncate text-sm">
            {item.description || "No description"}
          </span>
          {item.projectId ? <ProjectLabel projectId={item.projectId} /> : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {item.kinds.map((kind) => (
            <span
              key={kind}
              className="bg-plasma/10 text-plasma rounded-chip px-1.5 py-0.5 text-xs font-medium"
            >
              {problemLabels[kind]}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!item.projectId ? (
          <ProjectSelect
            value={null}
            onChange={(projectId) =>
              update.mutate({ entryId: item.id, projectId })
            }
            aria-label="Set the project"
            className="h-8 w-44 text-xs"
          />
        ) : null}
        <Button size="sm" variant="secondary" onClick={onEdit}>
          <Pencil /> Fix or ask
        </Button>
        <Button
          size="sm"
          variant="ghost"
          title="The entry is right. Hide it from this list."
          onClick={() => check.mutate({ entryId: item.id, checked: true })}
        >
          <Check /> It is right
        </Button>
      </div>
    </li>
  );
}
