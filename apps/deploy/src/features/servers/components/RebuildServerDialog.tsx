import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Select } from "~/ui/Select";
import { Spinner } from "~/ui/Spinner";

interface RebuildServerDialogProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function RebuildServerDialog({
  server,
  onPlanStarted,
}: RebuildServerDialogProps) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<string | null>(server.image?.name ?? null);
  // client-query: dialog data. The trigger prefetches it on intent, so the dialog opens
  // filled. It loads here only when the click comes first.
  const options = useQuery({
    ...trpc.servers.createOptions.queryOptions(),
    enabled: open,
  });
  const flow = usePlannedChange(trpc.servers, {
    onExecuted: ({ plan }) => onPlanStarted(plan.id),
  });
  const architecture = server.serverType.architecture;
  const items = (options.data?.images ?? []).flatMap((group) =>
    group.versions
      .filter((version) => version.architectures.includes(architecture))
      .map((version) => ({
        value: version.name,
        label: version.description,
        detail: version.name,
      })),
  );

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Button
            variant="secondary"
            {...prefetchOnIntent(
              () =>
                void queryClient.prefetchQuery(
                  trpc.servers.createOptions.queryOptions(),
                ),
            )}
          >
            <RotateCcw />
            {t("servers.rebuildServerDialog.rebuild")}
          </Button>
        }
        title={t("servers.rebuildServerDialog.title", { name: server.name })}
        description={t("servers.rebuildServerDialog.pickTheOperatingSystem")}
      >
        <div className="flex flex-col gap-4">
          {options.isPending ? (
            <Spinner />
          ) : (
            <Select
              items={items}
              value={image}
              onValueChange={setImage}
              placeholder={t("servers.rebuildServerDialog.pickAnImage")}
            />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("servers.rebuildServerDialog.cancel")}
            </Button>
            <Button
              variant="danger"
              disabled={!image}
              loading={flow.planning}
              onClick={() => {
                if (!image) return;
                setOpen(false);
                void flow.start({
                  operation: "server.rebuild",
                  input: { id: server.id, image },
                });
              }}
            >
              {t("servers.rebuildServerDialog.reviewRebuild")}
            </Button>
          </div>
        </div>
      </Dialog>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("servers.rebuildServerDialog.rebuildServer")}
      />
    </>
  );
}
