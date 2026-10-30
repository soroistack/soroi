import type { RecordSetRequest } from "~/features/dns/components/RecordTable";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AddRecordDialog } from "~/features/dns/components/AddRecordDialog";
import { ExportZoneButton } from "~/features/dns/components/ExportZoneButton";
import { ImportZoneDialog } from "~/features/dns/components/ImportZoneDialog";
import { NameserverPanel } from "~/features/dns/components/NameserverPanel";
import { PointToServerDialog } from "~/features/dns/components/PointToServerDialog";
import { RecordTable } from "~/features/dns/components/RecordTable";
import { ZoneStatusBadge } from "~/features/dns/components/ZoneStatusBadge";
import { RegistrationPanel } from "~/features/domains/components/RegistrationPanel";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { PageHeader } from "~/ui/PageHeader";

const CONFIRM_LABELS: Record<string, string> = {
  "zone.delete": "Delete zone",
  "zone.import": "Replace records",
  "dns_record.delete": "Delete record",
};

export function ZoneDetail({ zoneId }: { zoneId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: zone } = useSuspenseQuery(
    trpc.dns.get.queryOptions({ zoneId }),
  );
  const { data: registration } = useSuspenseQuery(
    trpc.domains.registrationForZone.queryOptions({ zoneId }),
  );
  const change = usePlannedChange(trpc.dns, {
    onExecuted: async ({ plan }) => {
      if (plan.operation === "zone.delete") {
        toast.success(`${plan.summary}: done.`);
        await navigate({ to: "/domains" });
        queryClient.removeQueries({
          queryKey: trpc.dns.get.queryKey({ zoneId }),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.dns.list.queryKey(),
        });
        return;
      }
      toast.success(`${plan.summary}: done.`);
      await queryClient.invalidateQueries({ queryKey: trpc.dns.pathKey() });
    },
  });

  const setRecord = (input: RecordSetRequest) =>
    change.start({ operation: "dns_record.set", input: { zoneId, ...input } });
  const editableCount = zone.recordSets.filter((set) => !set.managed).length;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={<span className="font-mono">{zone.name}</span>}
        description={<ZoneStatusBadge status={zone.status} />}
        meta={`${zone.recordSets.length} record sets · default TTL ${zone.ttl} s`}
        actions={
          <>
            <ExportZoneButton zoneId={zoneId} />
            <ImportZoneDialog
              zoneId={zoneId}
              onImport={(zonefile) =>
                change.start({
                  operation: "zone.import",
                  input: { zoneId, zonefile },
                })
              }
            />
            <Button
              variant="danger"
              disabled={change.planning}
              onClick={() =>
                void change.start({
                  operation: "zone.delete",
                  input: { zoneId },
                })
              }
            >
              <Trash2 />
              Delete zone
            </Button>
          </>
        }
      />

      <RegistrationPanel zoneId={zoneId} />
      <NameserverPanel zone={zone} boughtInOrbit={registration !== null} />

      <section
        className="flex flex-col gap-3"
        aria-labelledby="records-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="records-heading"
            className="font-display text-lg font-medium tracking-tight"
          >
            Records
          </h2>
          <div className="flex flex-wrap gap-2">
            <PointToServerDialog
              zoneName={zone.name}
              servers={zone.servers}
              onSet={setRecord}
            />
            <AddRecordDialog zoneName={zone.name} onAdd={setRecord} />
          </div>
        </div>
        <RecordTable
          zoneName={zone.name}
          records={zone.recordSets}
          disabled={change.planning}
          onSave={setRecord}
          onDelete={(record) =>
            void change.start({
              operation: "dns_record.delete",
              input: { zoneId, ...record },
            })
          }
        />
        {editableCount === 0 ? (
          <p className="text-fg-muted text-sm">
            No records of your own yet. Add one, or point the domain to a
            server.
          </p>
        ) : null}
      </section>

      <PlanConfirmDialog
        change={change}
        confirmLabel={(plan) => CONFIRM_LABELS[plan.operation] ?? "Save"}
      />
    </div>
  );
}
