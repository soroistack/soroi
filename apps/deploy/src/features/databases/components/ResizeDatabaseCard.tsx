import type { DatabaseDetailData } from "~/features/databases/database-types";
import type { DatabaseSize } from "~/features/databases/databases";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  SIZE_LABEL_KEYS,
  sizeOfServerType,
} from "~/features/databases/database-status";
import { DATABASE_SIZES } from "~/features/databases/databases";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { OptionTile } from "~/features/servers/components/OptionTile";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function ResizeDatabaseCard({
  database,
}: {
  database: DatabaseDetailData;
}) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // client-query: Hetzner prices may be unavailable. The loader prefetches them; a failure
  // disables the size picker instead of failing the page.
  const options = useQuery(trpc.databases.options.queryOptions());
  const [volumeGb, setVolumeGb] = useState(database.volumeGb + 10);
  const current = sizeOfServerType(database.serverType);
  const [size, setSize] = useState<DatabaseSize | null>(current);
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.pathKey(),
      });
      toast.success(t("databases.resizeDatabaseCard.resizeDone"));
    },
  });
  const reachable = ["available", "degraded"].includes(database.status);
  const sizeChanged = size !== null && size !== current;

  return (
    <>
      <Card
        title={t("databases.resizeDatabaseCard.size")}
        description={t("databases.resizeDatabaseCard.growTheDiskAny")}
      >
        <form
          noValidate
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void flow.start({
              operation: "database.resize",
              input: { id: database.id, volumeGb },
            });
          }}
        >
          <Field
            className="flex-1"
            label={t("databases.resizeDatabaseCard.diskSizeInGb")}
            hint={t("databases.resizeDatabaseCard.diskHint|Now {gb} GB. Disks only grow. No downtime.", { gb: database.volumeGb })}
          >
            <Input
              type="number"
              inputMode="numeric"
              mono
              min={database.volumeGb + 1}
              step={1}
              value={Number.isNaN(volumeGb) ? "" : volumeGb}
              onChange={(event) => setVolumeGb(event.target.valueAsNumber)}
            />
          </Field>
          <Button
            type="submit"
            disabled={!reachable || !(volumeGb > database.volumeGb)}
            loading={flow.planning}
          >
            {t("databases.resizeDatabaseCard.growDisk")}
          </Button>
        </form>
        <div className="border-line flex flex-col gap-3 border-t pt-4">
          <span className="text-fg text-sm font-medium">
            {t("databases.resizeDatabaseCard.serverSize")}
          </span>
          <div
            role="radiogroup"
            aria-label={t("databases.resizeDatabaseCard.serverSize")}
            className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
          >
            {(Object.keys(DATABASE_SIZES) as DatabaseSize[]).map((name) => {
              const details = options.data?.sizes.find(
                (entry) => entry.name === name,
              );
              return (
                <OptionTile
                  key={name}
                  selected={size === name}
                  onSelect={() => setSize(name)}
                >
                  <span className="text-fg text-sm font-medium">
                    {t(SIZE_LABEL_KEYS[name])}
                    {name === current ? (
                      <span className="text-fg-subtle font-normal">
                        {" "}
                        {t("databases.resizeDatabaseCard.now")}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-fg-muted text-[0.8125rem]">
                    {details?.cores ?? "…"}{" "}
                    {t("databases.resizeDatabaseCard.vcpu")}{" "}
                    {details?.memoryGb ?? "…"}{" "}
                    {t("databases.resizeDatabaseCard.gbRam")}
                  </span>
                </OptionTile>
              );
            })}
          </div>
          {sizeChanged ? (
            <Alert tone="info">
              {t("databases.resizeDatabaseCard.changingTheServerSize")}
            </Alert>
          ) : null}
          <Button
            className="self-start"
            disabled={!reachable || !sizeChanged}
            loading={flow.planning}
            onClick={() => {
              if (!size) return;
              void flow.start({
                operation: "database.resize",
                input: {
                  id: database.id,
                  serverType: DATABASE_SIZES[size].serverType,
                },
              });
            }}
          >
            {t("databases.resizeDatabaseCard.changeServerSize")}
          </Button>
        </div>
      </Card>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={(plan) =>
          plan.destructive
            ? t(
                "databases.resizeDatabaseCard.resizeWithDowntime",
              )
            : t("databases.resizeDatabaseCard.growDisk")
        }
      />
    </>
  );
}
