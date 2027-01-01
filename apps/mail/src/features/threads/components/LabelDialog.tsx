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
import { labelNames, sameName } from "~/features/threads/label-names";
import { byBox } from "~/features/threads/thread-change";
import { useTRPC } from "~/platform/trpc-client";

export function LabelDialog({
  threads,
  onPick,
  onClose,
}: {
  threads: ThreadView[];
  onPick: (labels: LabelView[], everywhere: boolean) => void;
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
      onError: (error) => toast.error(error.message),
    }),
  );
  const boxes = byBox(threads).map((part) => part.box);
  const has = (item: ThreadView, name: string) =>
    item.labels.some((own) => sameName(own.name, name));
  const pick = async (name: string) => {
    const everywhere = threads.every((item) => has(item, name));
    const found = await Promise.all(
      boxes.map(
        (own) =>
          labels.find(
            (label) => label.box === own && sameName(label.name, name),
          ) ?? create.mutateAsync({ box: own, name: name.slice(0, 100) }),
      ),
    );
    onPick(found, everywhere);
  };
  return (
    <Picker
      title="Label"
      placeholder="Label, or a new name"
      onClose={onClose}
      rowsFor={(text) => {
        const known = labelNames(labels).map((name) => {
          const everywhere = threads.every((item) => has(item, name));
          const Icon = everywhere ? Check : Tag;
          return {
            id: name,
            name,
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
            run: () => void pick(name),
          };
        });
        const wanted = text.toLowerCase();
        const same = known.some((row) => sameName(row.name, text));
        return [
          ...known.filter((row) => row.name.toLowerCase().includes(wanted)),
          ...(text && !same
            ? [
                {
                  id: "new",
                  name: `New label "${text}"`,
                  icon: <Plus className="text-fg-subtle size-4 shrink-0" />,
                  run: () => void pick(text),
                },
              ]
            : []),
        ];
      }}
    />
  );
}
