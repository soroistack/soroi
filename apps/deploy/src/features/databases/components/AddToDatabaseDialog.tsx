import type { MessageKey } from "~/features/i18n/messages";
import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { pgIdentifierSchema } from "~/features/databases/databases";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { OptionTile } from "~/features/servers/components/OptionTile";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

type Kind = "database" | "user";

const KINDS = [
  {
    value: "database",
    label: "databases.addToDatabaseDialog.kind.database",
    text: "databases.addToDatabaseDialog.anEmptyPostgresDatabase",
  },
  {
    value: "user",
    label: "databases.addToDatabaseDialog.kind.user",
    text: "databases.addToDatabaseDialog.kind.userText",
  },
] as const satisfies readonly { value: Kind; label: MessageKey; text: MessageKey }[];

export function AddToDatabaseDialog({
  database,
}: {
  database: DatabaseDetailData;
}) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("database");
  const [name, setName] = useState("");
  const [access, setAccess] = useState("app");
  const [error, setError] = useState<string | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async () => {
      setOpen(false);
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.pendingReveals.queryKey({ id: database.id }),
      });
      toast.success(
        kind === "user"
          ? t(
              "databases.addToDatabaseDialog.userCreatedRevealIts",
            )
          : t(
              "databases.addToDatabaseDialog.databaseCreated",
            ),
      );
    },
  });
  const reachable = ["available", "degraded", "provisioning"].includes(
    database.status,
  );

  async function submit() {
    const parsed = pgIdentifierSchema.safeParse(name);
    setError(parsed.success ? null : (parsed.error.issues[0]?.message ?? null));
    if (!parsed.success) return;
    if (kind === "database") {
      await flow.start({
        operation: "database.create_database",
        input: { id: database.id, database: parsed.data },
      });
      return;
    }
    const target =
      access.trim() === "" ? null : pgIdentifierSchema.safeParse(access);
    setAccessError(
      target && !target.success
        ? (target.error.issues[0]?.message ?? null)
        : null,
    );
    if (target && !target.success) return;
    await flow.start({
      operation: "database.create_user",
      input: {
        id: database.id,
        role: parsed.data,
        database: target?.data,
      },
    });
  }

  return (
    <>
      <Dialog
        open={open && !flow.planned}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setName("");
            setError(null);
            setAccessError(null);
          }
        }}
        trigger={
          <Button size="sm" disabled={!reachable}>
            <Plus />
            {t("databases.addToDatabaseDialog.addADatabaseOr")}
          </Button>
        }
        title={t("databases.addToDatabaseDialog.addADatabaseOr")}
        description={t("databases.addToDatabaseDialog.inside|Inside \"{name}\". Free.", { name: database.name })}
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div
            role="radiogroup"
            aria-label={t("databases.addToDatabaseDialog.whatToAdd")}
            className="grid gap-2 sm:grid-cols-2"
          >
            {KINDS.map((entry) => (
              <OptionTile
                key={entry.value}
                selected={kind === entry.value}
                onSelect={() => setKind(entry.value)}
              >
                <span className="text-fg text-sm font-medium">
                  {t(entry.label)}
                </span>
                <span className="text-fg-muted text-[0.8125rem]">
                  {t(entry.text)}
                </span>
              </OptionTile>
            ))}
          </div>
          <Field
            label={t("databases.addToDatabaseDialog.name")}
            hint={t("databases.addToDatabaseDialog.lowercaseLettersDigitsAnd")}
            error={error}
          >
            <Input
              mono
              autoComplete="off"
              placeholder={kind === "user" ? "shop_app" : "shop"}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          {kind === "user" ? (
            <Field
              label={t("databases.addToDatabaseDialog.fullAccessToDatabase")}
              hint={t("databases.addToDatabaseDialog.leaveEmptyForA")}
              error={accessError}
            >
              <Input
                mono
                autoComplete="off"
                value={access}
                onChange={(event) => setAccess(event.target.value)}
              />
            </Field>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("databases.addToDatabaseDialog.cancel")}
            </Button>
            <Button type="submit" variant="primary" loading={flow.planning}>
              {kind === "user"
                ? t("databases.addToDatabaseDialog.addUser")
                : t("databases.addToDatabaseDialog.addDatabase")}
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={
          kind === "user"
            ? t("databases.addToDatabaseDialog.createUser")
            : t("databases.addToDatabaseDialog.createDatabase")
        }
      />
    </>
  );
}
