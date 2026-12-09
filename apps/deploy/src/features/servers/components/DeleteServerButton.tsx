import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function DeleteServerButton({ server }: { server: ServerDetailData }) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const flow = usePlannedChange(trpc.servers, {
    onExecuted: () => {
      toast.success(
        t("servers.deleteServerButton.deleting", { name: server.name }),
      );
      void queryClient.invalidateQueries({
        queryKey: trpc.servers.list.queryKey(),
      });
      void navigate({ to: "/servers" });
    },
  });

  return (
    <>
      <Button
        variant="danger"
        loading={flow.planning}
        onClick={() =>
          void flow.start({
            operation: "server.delete",
            input: { id: server.id },
          })
        }
      >
        <Trash2 />
        {t("servers.deleteServerButton.deleteServer")}
      </Button>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("servers.deleteServerButton.deleteServer")}
      />
    </>
  );
}
