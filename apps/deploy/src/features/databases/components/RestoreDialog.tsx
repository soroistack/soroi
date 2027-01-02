import type {
  BackupListRow,
  DatabaseDetailData,
} from "~/features/databases/database-types";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { z } from "zod/v4";
import { databaseNameSchema } from "~/features/databases/databases";
import { formatMoment, restoreNameFor } from "~/features/databases/restores";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

interface RestoreDialogProps {
  database: DatabaseDetailData;
  backup: BackupListRow;
  onClose: () => void;
}

export function RestoreDialog({
  database,
  backup,
  onClose,
}: RestoreDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // Null until the person types. The default is the first free name.
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data: taken } = useSuspenseQuery(trpc.databases.list.queryOptions());
  const name =
    typed ??
    restoreNameFor(
      database.name,
      taken.map((row) => row.name),
    );
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async ({ plan, result }) => {
      onClose();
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
      input: { id: database.id, name: parsed.data, backupId: backup.id },
    });
  }

  return (
    <>
      <Dialog
        open={!flow.planned}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        title={`Restore the backup of ${formatMoment(backup.createdAt)}`}
        description={`Soroi Deploy restores into a NEW database server. "${database.name}" keeps running. Switch over when you have checked the copy.`}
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
            hint="Holds the data as it was when this backup was made."
            error={error}
          >
            <Input
              autoComplete="off"
              value={name}
              onChange={(event) => setTyped(event.target.value)}
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onClose}>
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
