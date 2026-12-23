import type { Board } from "~/features/notes/board";
import type { Line } from "~/features/notes/server/service";
import { Button, ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { BoardView } from "~/features/notes/components/BoardView";
import { useZone } from "~/features/session/components/use-zone";
import { clock, dateTime } from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

export function CallNotesSection({
  call,
  title,
  meetingId,
}: {
  call: { id: string; startedAt: Date; board: Board; lines: Line[] };
  title: string;
  meetingId: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const zone = useZone();
  const when = dateTime(call.startedAt, zone);
  const remove = useMutation(
    trpc.notes.removeCall.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(
          trpc.notes.ofMeeting.queryFilter({ meetingId }),
        ),
      onError: (error) => toast.error(error.message),
    }),
  );
  const text = call.lines
    .map(
      (line) => `[${clock(line.saidAt, zone)}] ${line.speaker}: ${line.text}`,
    )
    .join("\n");
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium">{when}</h2>
        <div className="flex gap-1">
          {call.lines.length > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void navigator.clipboard
                  .writeText(`${title}, ${when}\n\n${text}`)
                  .then(() => toast.success("Transcript copied."))
              }
            >
              <Copy />
              Copy transcript
            </Button>
          ) : null}
          <ConfirmButton
            size="sm"
            variant="ghost"
            confirmLabel="Delete these notes?"
            onConfirm={() => remove.mutate({ callId: call.id })}
          >
            Delete
          </ConfirmButton>
        </div>
      </div>
      {call.board.title || call.board.blocks.length > 0 ? (
        <BoardView board={call.board} />
      ) : null}
      {call.lines.length > 0 ? (
        <ol className="flex flex-col gap-2">
          {call.lines.map((line) => (
            <li
              key={line.id}
              className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2"
            >
              <span className="text-fg-subtle text-caption pt-0.5 tabular-nums">
                {clock(line.saidAt, zone)}
              </span>
              <span className="wrap-anywhere">
                <span className="text-fg-muted">{line.speaker}: </span>
                {line.text}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
