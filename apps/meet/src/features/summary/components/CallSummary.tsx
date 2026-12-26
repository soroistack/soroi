import type { Shape } from "~/features/summary/board";
import { Button, ConfirmButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { useZone } from "~/features/session/components/use-zone";
import { Whiteboard } from "~/features/summary/components/Whiteboard";
import { dateTime } from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

export function CallSummary({
  call,
  title,
  meetingId,
}: {
  call: { id: string; startedAt: Date; summary: string; board: Shape[] };
  title: string;
  meetingId: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const zone = useZone();
  const when = dateTime(call.startedAt, zone);
  const remove = useMutation(
    trpc.summary.removeCall.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(
          trpc.summary.ofMeeting.queryFilter({ meetingId }),
        ),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium">{when}</h2>
        <div className="flex gap-1">
          {call.summary ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void navigator.clipboard
                  .writeText(`${title}, ${when}\n\n${call.summary}`)
                  .then(() => toast.success("Summary copied."))
              }
            >
              <Copy />
              Copy
            </Button>
          ) : null}
          <ConfirmButton
            size="sm"
            variant="ghost"
            confirmLabel="Delete this summary?"
            onConfirm={() => remove.mutate({ callId: call.id })}
          >
            Delete
          </ConfirmButton>
        </div>
      </div>
      {call.summary ? (
        <p className="max-w-3xl wrap-anywhere whitespace-pre-wrap">
          {call.summary}
        </p>
      ) : null}
      {call.board.length > 0 ? (
        <Whiteboard board={call.board} className="aspect-video w-full" />
      ) : null}
    </section>
  );
}
