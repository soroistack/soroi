import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/servers/components/PlanConfirmDialog";
import { useServerPlan } from "~/features/servers/components/use-server-plan";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function DeleteServerButton({ server }: { server: ServerDetailData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const flow = useServerPlan({
    onExecuted: () => {
      toast.success(`Server "${server.name}" is being deleted.`);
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
        Delete server
      </Button>
      {flow.planned ? (
        <PlanConfirmDialog
          plan={flow.planned}
          confirmLabel="Delete server"
          confirmText={server.name}
          onConfirm={flow.run}
          onClose={flow.close}
        />
      ) : null}
    </>
  );
}
