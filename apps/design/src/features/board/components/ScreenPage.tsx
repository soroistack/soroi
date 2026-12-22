import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ScreenView } from "~/features/board/components/ScreenView";
import { useLiveBoard } from "~/features/live/use-live-board";
import { useTRPC } from "~/platform/trpc-client";

export function ScreenPage({
  prototypeId,
  screenId,
}: {
  prototypeId: string;
  screenId: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: board } = useSuspenseQuery(
    trpc.prototypes.get.queryOptions({ prototypeId }),
  );
  useLiveBoard(prototypeId, null, (version) => {
    if (version !== board.version)
      void queryClient.invalidateQueries({
        queryKey: trpc.prototypes.get.queryKey({ prototypeId }),
      });
  });
  return (
    <ScreenView
      key={screenId}
      board={board}
      screenId={screenId}
      share={null}
      onBack={() =>
        void navigate({ to: "/p/$prototypeId", params: { prototypeId } })
      }
      onScreen={(next) =>
        void navigate({
          to: "/p/$prototypeId/s/$screenId",
          params: { prototypeId, screenId: next },
          replace: true,
        })
      }
    />
  );
}
