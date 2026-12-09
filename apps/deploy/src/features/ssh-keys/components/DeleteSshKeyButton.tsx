import type { SshKeyRow } from "~/features/ssh-keys/ssh-key-types";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { IconButton } from "~/ui/IconButton";

export function DeleteSshKeyButton({ sshKey }: { sshKey: SshKeyRow }) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const change = usePlannedChange(trpc.sshKeys, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.sshKeys.list.queryKey(),
      });
      toast.success(t("sshKeys.deleted", { name: sshKey.name }));
    },
  });

  return (
    <>
      <IconButton
        size="sm"
        label={t("sshKeys.deleteLabel", { name: sshKey.name })}
        icon={<Trash2 />}
        disabled={change.planning}
        onClick={() =>
          void change.start({
            operation: "ssh_key.delete",
            input: { id: sshKey.id },
          })
        }
      />
      <PlanConfirmDialog
        change={change}
        confirmLabel={t("sshKeys.deleteSshKeyButton.deleteSshKey")}
      />
    </>
  );
}
