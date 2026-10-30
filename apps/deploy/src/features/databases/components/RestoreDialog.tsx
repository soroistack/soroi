import type { RestorePoint } from "~/features/databases/backup-timeline";
import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { History } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod/v4";
import {
  formatMoment,
  restoreNameFor,
  restoreTargetOf,
} from "~/features/databases/backup-timeline";
import { databaseNameSchema } from "~/features/databases/databases";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

interface RestoreDialogProps {
  database: DatabaseDetailData;
  point: RestorePoint;
  // How the point reads to a person, e.g. "Oct 28, 14:05 UTC".
  pointLabel: string;
}

export function RestoreDialog({
  database,
  point,
  pointLabel,
}: RestoreDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  // Null until the person types: the default waits for the list of taken names.
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useQuery({
    ...trpc.databases.list.queryOptions(),
    enabled: open,
  });
  const name =
    typed ??
    restoreNameFor(
      database.name,
      (list.data ?? []).map((row) => row.name),
    );
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async ({ plan, result }) => {
      setOpen(false);
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.pathKey(),
      });
      toast.success(
        `Restoring into "${name}". "${database.name}" keeps running.`,
      );
      const created = z.object({ id: z.string() }).safeParse(result);
      if (created.success) {
        await navigate({
          to: "/databases/$databaseId",
          params: { databaseId: created.data.id },
          search: { plan: plan.id },
        });
      }
    },
  });

  async function submit() {
    const parsed = databaseNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a name.");
      return;
    }
    setError(null);
    await flow.start({
      operation: "database.restore",
      input: { id: database.id, name: parsed.data, ...restoreTargetOf(point) },
    });
  }

  return (
    <>
      <Dialog
        open={open && !flow.planned}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setTyped(null);
            setError(null);
          }
        }}
        trigger={
          <Button variant="primary">
            <History />
            Restore to this time
          </Button>
        }
        title={`Restore to ${pointLabel}`}
        description={`Orbit restores into a NEW database server. "${database.name}" keeps running. Switch over when you have checked the copy.`}
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field
            label="Name of the new database"
            hint={
              point.kind === "time"
                ? `Holds the data as it was at ${formatMoment(point.time)}.`
                : "Holds the data as it was when this backup ended."
            }
            error={error}
          >
            <Input
              autoComplete="off"
              value={name}
              onChange={(event) => setTyped(event.target.value)}
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={flow.planning}>
              Review restore
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog
        change={flow}
        confirmLabel="Restore into new database"
      />
    </>
  );
}
