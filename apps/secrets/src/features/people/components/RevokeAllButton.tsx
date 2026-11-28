import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { ConfirmButton } from "~/ui/ConfirmButton";

// One click (plus a confirm): ends every grant and removes the person from the workspace.
export function RevokeAllButton({
  userId,
  name,
}: {
  userId: string;
  name: string;
}) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const revokeAll = useMutation(
    trpc.people.revokeAll.mutationOptions({
      onSuccess: async ({ projects, toRotate }) => {
        toast.success(`${name} has no access now`, {
          description: `Ended access to ${projects} ${projects === 1 ? "project" : "projects"}. ${toRotate} secrets to rotate.`,
        });
        await queryClient.invalidateQueries();
        await router.invalidate();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <ConfirmButton
      variant="danger"
      loading={revokeAll.isPending}
      confirmLabel={`Click again to revoke ${name}`}
      onConfirm={() => revokeAll.mutate({ userId })}
    >
      <ShieldOff />
      Revoke all access
    </ConfirmButton>
  );
}
