import { useState } from "react";
import { ConfirmDialog } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CopyPlus, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BoardCanvas } from "~/features/board/components/BoardCanvas";
import { PresenceAvatars } from "~/features/board/components/PresenceAvatars";
import { useLiveBoard } from "~/features/live/use-live-board";
import { ShareDialog } from "~/features/prototypes/components/ShareDialog";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function BoardPage({ prototypeId }: { prototypeId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const { data: board } = useSuspenseQuery(
    trpc.prototypes.get.queryOptions({ prototypeId }),
  );
  const owner = board.access === "owner";

  const { cursors, sendCursor } = useLiveBoard(prototypeId, null, (version) => {
    if (version !== board.version)
      void queryClient.invalidateQueries({
        queryKey: trpc.prototypes.get.queryKey({ prototypeId }),
      });
  });

  const remove = useMutation(
    trpc.prototypes.delete.mutationOptions({
      onSuccess: () => navigate({ to: "/" }),
      onError: (error) => toast.error(error.message),
    }),
  );
  const leave = useMutation(
    trpc.prototypes.leave.mutationOptions({
      onSuccess: () => navigate({ to: "/" }),
    }),
  );
  const copy = useMutation(
    trpc.prototypes.copy.mutationOptions({
      onSuccess: (created) => {
        toast.success("Copied to your workspace.");
        void navigate({
          to: "/p/$prototypeId",
          params: { prototypeId: created.id },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="bg-surface flex h-12 shrink-0 items-center gap-3 px-3">
        <Link
          to="/"
          title="All boards"
          className="text-fg-muted hover:text-fg hover:bg-raised rounded-control grid size-8 place-items-center"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="flex min-w-0 flex-col">
          <h1 className="truncate text-sm font-semibold">{board.title}</h1>
          {board.brief ? (
            <p className="text-fg-subtle text-2xs truncate" title={board.brief}>
              {board.brief}
            </p>
          ) : null}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <PresenceAvatars cursors={cursors} />
          {owner && board.shares ? (
            <ShareDialog prototypeId={board.id} shares={board.shares} />
          ) : null}
          {!owner ? (
            <Button
              size="sm"
              loading={copy.isPending}
              onClick={() => copy.mutate({ prototypeId })}
            >
              <CopyPlus />
              Make a copy
            </Button>
          ) : null}
          {!owner ? (
            <Button
              size="icon"
              variant="ghost"
              title="Remove from my list"
              onClick={() => leave.mutate({ prototypeId })}
            >
              <LogOut />
            </Button>
          ) : (
            <Button
              size="icon"
              variant="ghost"
              title="Delete board"
              onClick={() => setConfirmingDelete(true)}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </div>
      {confirmingDelete && (
        <ConfirmDialog
          title={`Delete "${board.title}" and all its screens?`}
          confirmLabel="Delete board"
          onConfirm={() => remove.mutate({ prototypeId })}
          onClose={() => setConfirmingDelete(false)}
        />
      )}
      <BoardCanvas
        board={board}
        share={null}
        cursors={cursors}
        onCursor={sendCursor}
        onOpen={(screenId) =>
          void navigate({
            to: "/p/$prototypeId/s/$screenId",
            params: { prototypeId, screenId },
          })
        }
      />
    </main>
  );
}
