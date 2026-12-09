import type { RestorePoint } from "~/features/databases/backup-timeline";
import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { History } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod/v4";
import {
  restoreNameFor,
  restoreTargetOf,
} from "~/features/databases/backup-timeline";
import { databaseNameSchema } from "~/features/databases/databases";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { useFormat } from "~/features/i18n/use-t";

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
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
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
      setOpen(false);
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.pathKey(),
      });
      toast.success(
        t("databases.restoreDialog.restoring|Restoring into \"{copy}\". \"{name}\" keeps running.", { copy: name, name: database.name }),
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
      setError(
        parsed.error.issues[0]?.message ??
          t("databases.restoreDialog.enterAName"),
      );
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
            {t("databases.restoreDialog.restoreToThisTime")}
          </Button>
        }
        title={t("databases.restoreDialog.title|Restore to {point}", { point: pointLabel })}
        description={t("databases.restoreDialog.description|Soroi Deploy restores into a NEW database server. \"{name}\" keeps running. Switch over when you have checked the copy.", { name: database.name })}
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
            label={t("databases.restoreDialog.nameOfTheNew")}
            hint={
              point.kind === "time"
                ? t("databases.restoreDialog.holdsAt|Holds the data as it was at {moment}.", { moment: format.moment(point.time) })
                : t(
                    "databases.restoreDialog.holdsTheDataAs",
                  )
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
              {t("databases.restoreDialog.cancel")}
            </Button>
            <Button type="submit" variant="primary" loading={flow.planning}>
              {t("databases.restoreDialog.reviewRestore")}
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("databases.restoreDialog.restoreIntoNewDatabase")}
      />
    </>
  );
}
