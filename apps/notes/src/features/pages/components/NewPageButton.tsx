import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { putInList } from "~/features/pages/page-cache";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function NewPageButton({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation(
    trpc.pages.create.mutationOptions({
      onSuccess: (created) => {
        putInList(queryClient, trpc, created);
        void navigate({ to: "/p/$pageId", params: { pageId: created.id } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Button
      variant={compact ? "ghost" : "primary"}
      size={compact ? "icon" : "sm"}
      className={className}
      loading={create.isPending}
      aria-label={compact ? "New page" : undefined}
      title={compact ? "New page" : undefined}
      onClick={() => create.mutate({})}
    >
      {create.isPending ? null : <Plus />}
      {compact ? null : "New page"}
    </Button>
  );
}
