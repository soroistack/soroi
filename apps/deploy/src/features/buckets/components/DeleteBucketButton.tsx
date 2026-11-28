import type { BucketRowView } from "~/features/buckets/bucket-types";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { IconButton } from "~/ui/IconButton";

export function DeleteBucketButton({ bucket }: { bucket: BucketRowView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const change = usePlannedChange(trpc.buckets, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({ queryKey: trpc.buckets.pathKey() });
      toast.success(`Bucket "${bucket.name}" deleted.`);
    },
  });

  return (
    <>
      <IconButton
        size="sm"
        label={`Delete bucket ${bucket.name}`}
        icon={<Trash2 />}
        disabled={change.planning}
        onClick={() =>
          void change.start({
            operation: "bucket.delete",
            input: { id: bucket.id },
          })
        }
      />
      <PlanConfirmDialog change={change} confirmLabel="Delete bucket" />
    </>
  );
}
