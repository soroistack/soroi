import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ScreenView } from "~/features/board/components/ScreenView";
import { useLiveBoard } from "~/features/live/use-live-board";
import { SharedHeader } from "~/features/sharing/components/SharedHeader";
import { useTRPC } from "~/platform/trpc-client";

export function SharedScreenPage({
  token,
  screenId,
}: {
  token: string;
  screenId: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: board } = useSuspenseQuery(
    trpc.prototypes.shared.queryOptions({ token }),
  );
  useLiveBoard(board.id, token, (version) => {
    if (version !== board.version)
      void queryClient.invalidateQueries({
        queryKey: trpc.prototypes.shared.queryKey({ token }),
      });
  });
  return (
    <div className="flex h-dvh flex-col">
      <SharedHeader />
      <ScreenView
        key={screenId}
        board={board}
        screenId={screenId}
        share={token}
        onBack={() => void navigate({ to: "/s/$token", params: { token } })}
        onScreen={(next) =>
          void navigate({
            to: "/s/$token/$optionId",
            params: { token, optionId: next },
            replace: true,
          })
        }
      />
    </div>
  );
}
