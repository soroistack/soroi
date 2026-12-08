import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { BoardCanvas } from "~/features/board/components/BoardCanvas";
import { PresenceAvatars } from "~/features/board/components/PresenceAvatars";
import { useLiveBoard } from "~/features/live/use-live-board";
import { SharedHeader } from "~/features/sharing/components/SharedHeader";
import { accountLoginUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";

// What a signed-out visitor of a share link sees: the board and a way in.
export function SharedBoardPage({ token }: { token: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: board } = useSuspenseQuery(
    trpc.prototypes.shared.queryOptions({ token }),
  );
  const { cursors, sendCursor } = useLiveBoard(board.id, token, (version) => {
    if (version !== board.version)
      void queryClient.invalidateQueries({
        queryKey: trpc.prototypes.shared.queryKey({ token }),
      });
  });

  return (
    <div className="flex h-dvh flex-col">
      <SharedHeader>
        <p className="text-fg-muted mr-2 hidden truncate text-sm sm:block">
          {board.title}
        </p>
        <PresenceAvatars cursors={cursors} />
        <a
          href={accountLoginUrl(`/s/${token}`)}
          className={buttonVariants({
            size: "sm",
            variant: board.access === "edit" ? "primary" : "secondary",
          })}
        >
          <LogIn />
          {board.access === "edit"
            ? "Sign in to edit with your agent"
            : "Sign in"}
        </a>
      </SharedHeader>
      <BoardCanvas
        board={board}
        share={token}
        cursors={cursors}
        onCursor={sendCursor}
        onOpen={(screenId) =>
          void navigate({
            to: "/s/$token/$optionId",
            params: { token, optionId: screenId },
          })
        }
      />
    </div>
  );
}
