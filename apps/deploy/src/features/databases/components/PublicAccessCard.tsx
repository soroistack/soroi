import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CidrListEditor } from "~/features/databases/components/CidrListEditor";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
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
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(database.publicAccess);
  const [cidrs, setCidrs] = useState<string[]>(database.allowedCidrs);
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.pathKey(),
      });
      toast.success(
        t(
          "databases.publicAccessCard.internetAccessUpdated",
        ),
      );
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
        title={t("databases.publicAccessCard.internetAccess")}
        description={t("databases.publicAccessCard.offByDefaultYour")}
      >
        <Switch
          label={t("databases.publicAccessCard.allowConnectionsFromThe")}
          checked={enabled}
          onCheckedChange={setEnabled}
        />
        {enabled ? (
          <>
            <p className="text-fg-muted text-sm">
              {t("databases.publicAccessCard.onlyTheseIpRanges")}
              {database.publicHost ? (
                <>
                  {t("databases.publicAccessCard.address")}
                  <span className="text-fg font-mono">
                    {database.publicHost}
                  </span>
                </>
              ) : null}
            </p>
            <CidrListEditor value={cidrs} onChange={setCidrs} />
          </>
        ) : null}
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
          {t("databases.publicAccessCard.reviewAccess")}
        </Button>
      </Card>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("databases.publicAccessCard.updateAccess")}
      />
    </>
  );
}
