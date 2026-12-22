import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CidrListEditor } from "~/features/databases/components/CidrListEditor";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Switch } from "~/ui/Switch";

function sameList(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((entry) => b.includes(entry));
}

export function PublicAccessCard({
  database,
}: {
  database: DatabaseDetailData;
}) {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(database.publicAccess);
  const [cidrs, setCidrs] = useState<string[]>(database.allowedCidrs);
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.pathKey(),
      });
      toast.success("Internet access updated.");
    },
  });
  const changed =
    enabled !== database.publicAccess ||
    (enabled && !sameList(cidrs, database.allowedCidrs));
  const reachable = ["available", "degraded", "provisioning"].includes(
    database.status,
  );

  return (
    <>
      <Card
        title="Internet access"
        description="Off by default. Your servers always connect over the private network."
      >
        <fieldset disabled={!canManage} className="flex flex-col gap-4">
          <Switch
            label="Allow connections from the internet"
            checked={enabled}
            disabled={!canManage}
            onCheckedChange={setEnabled}
          />
          {enabled ? (
            <>
              <p className="text-fg-muted text-sm">
                Only these IP ranges get through the firewall. Connections must
                use TLS.
                {database.publicHost ? (
                  <>
                    {" "}
                    Address:{" "}
                    <span className="text-fg font-mono">
                      {database.publicHost}
                    </span>
                  </>
                ) : null}
              </p>
              <CidrListEditor value={cidrs} onChange={setCidrs} />
            </>
          ) : null}
        </fieldset>
        <ManagersOnly note="Only owners and admins can change this.">
          <Button
            className="self-start"
            disabled={!reachable || !changed || (enabled && cidrs.length === 0)}
            loading={flow.planning}
            onClick={() =>
              void flow.start({
                operation: "database.set_public_access",
                input: {
                  id: database.id,
                  publicAccess: enabled,
                  allowedCidrs: enabled ? cidrs : [],
                },
              })
            }
          >
            Review access
          </Button>
        </ManagersOnly>
      </Card>
      <PlanConfirmDialog change={flow} confirmLabel="Update access" />
    </>
  );
}
