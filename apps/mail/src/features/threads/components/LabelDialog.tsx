import type { LabelView, ThreadView } from "~/features/threads/server/service";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Check, Plus, Tag } from "lucide-react";
import { toast } from "sonner";
import { useBox } from "~/features/mailbox/components/use-box";
import { Picker } from "~/features/shell/components/Picker";
import { useTRPC } from "~/platform/trpc-client";

export function LabelDialog({
  threads,
  onPick,
  onClose,
}: {
  threads: ThreadView[];
  onPick: (label: LabelView) => void;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const box = useBox();
  const { data: labels } = useSuspenseQuery(
    trpc.threads.labels.queryOptions({ box }),
  );
  const create = useMutation(
    trpc.threads.createLabel.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.threads.labels.pathFilter()),
    }),
  );
  return (
    <Picker
      title="Label"
      placeholder="Label, or a new name"
      onClose={onClose}
      rowsFor={(text) => {
        const known = labels.map((label) => {
          const everywhere = threads.every((item) =>
            item.labels.some((own) => own.id === label.id),
          );
          const Icon = everywhere ? Check : Tag;
          return {
            id: label.id,
            name: label.name,
            detail: everywhere ? "Enter takes it off" : undefined,
            icon: (
              <Icon
                className={
                  everywhere
                    ? "text-accent size-4 shrink-0"
                    : "text-fg-subtle size-4 shrink-0"
                }
              />
            ),
            run: () => onPick(label),
          };
        });
        const wanted = text.toLowerCase();
        const same = labels.some((item) => item.name.toLowerCase() === wanted);
        return [
          ...known.filter((row) => row.name.toLowerCase().includes(wanted)),
          ...(text && !same
            ? [
                {
                  id: "new",
                  name: `New label "${text}"`,
                  icon: <Plus className="text-fg-subtle size-4 shrink-0" />,
                  run: () =>
                    void create
                      .mutateAsync({ box, name: text.slice(0, 100) })
                      .then(onPick, (error: Error) =>
                        toast.error(error.message),
                      ),
                },
              ]
            : []),
        ];
      }}
    />
  );
}
