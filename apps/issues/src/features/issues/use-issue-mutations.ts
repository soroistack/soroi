import type { Card } from "~/features/issues/use-board-data";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sortOrderBetween } from "~/features/issues/issues";
import { useTRPC } from "~/platform/trpc-client";

// Board changes show at once and roll back when the server refuses them.
export function useIssueMutations() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const boardKey = trpc.issues.board.queryKey();

  const patchBoard = async (change: (cards: Card[]) => Card[]) => {
    await queryClient.cancelQueries({ queryKey: boardKey });
    const previous = queryClient.getQueryData<Card[]>(boardKey);
    if (previous) queryClient.setQueryData(boardKey, change(previous));
    return { previous };
  };
  const rollback = (context: { previous?: Card[] } | undefined) => {
    if (context?.previous) queryClient.setQueryData(boardKey, context.previous);
  };
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: boardKey }),
      queryClient.invalidateQueries({ queryKey: trpc.issues.get.pathKey() }),
    ]);

  const update = useMutation(
    trpc.issues.update.mutationOptions({
      onMutate: ({ id, description: _d, title, ...fields }) =>
        patchBoard((cards) =>
          cards.map((c) =>
            c.id === id
              ? {
                  ...c,
                  ...fields,
                  title: title ?? c.title,
                  assigneeId:
                    fields.assigneeId === undefined
                      ? c.assigneeId
                      : fields.assigneeId,
                  labelIds: fields.labelIds ?? c.labelIds,
                  stateId: fields.stateId ?? c.stateId,
                  priority: fields.priority ?? c.priority,
                }
              : c,
          ),
        ),
      onError: (_e, _v, context) => rollback(context),
      onSettled: refresh,
    }),
  );

  const move = useMutation(
    trpc.issues.move.mutationOptions({
      onMutate: ({ id, stateId, beforeId, afterId }) =>
        patchBoard((cards) => {
          const orderOf = (cardId: string | null) =>
            cards.find((c) => c.id === cardId)?.sortOrder;
          const sortOrder = sortOrderBetween(
            orderOf(beforeId),
            orderOf(afterId),
          );
          return cards
            .map((c) => (c.id === id ? { ...c, stateId, sortOrder } : c))
            .sort((a, b) => a.sortOrder - b.sortOrder);
        }),
      onError: (_e, _v, context) => rollback(context),
      onSettled: refresh,
    }),
  );

  // The new issue goes into the cache before the page opens. The board refetch runs in the
  // background, so the card does not show behind the dialog first.
  const create = useMutation(
    trpc.issues.create.mutationOptions({
      onSuccess: (created) => {
        queryClient.setQueryData(
          trpc.issues.get.queryKey({ ref: created.identifier }),
          created,
        );
        void queryClient.invalidateQueries({ queryKey: boardKey });
      },
    }),
  );

  const remove = useMutation(
    trpc.issues.delete.mutationOptions({
      onMutate: ({ id }) =>
        patchBoard((cards) => cards.filter((c) => c.id !== id)),
      onError: (_e, _v, context) => rollback(context),
      onSettled: refresh,
    }),
  );

  return { update, move, create, remove };
}
