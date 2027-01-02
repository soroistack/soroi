import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { pgIdentifierSchema } from "~/features/databases/databases";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { OptionTile } from "~/features/servers/components/OptionTile";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

type Kind = "database" | "user";

const KINDS = [
  {
    value: "database",
    label: "A database",
    text: "An empty Postgres database on the same server.",
  },
  {
    value: "user",
    label: "A user",
    text: "A login with its own password. Not a superuser.",
  },
] as const;

export function AddToDatabaseDialog({
  database,
}: {
  database: DatabaseDetailData;
}) {
  const trpc = useTRPC();
  const canManage = useCanManage();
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
          ? "User created. Reveal its password at the top of the page."
          : "Database created.",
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

  if (!canManage) return null;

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
            Add a database or user
          </Button>
        }
        title="Add a database or user"
        description={`Inside "${database.name}". Free.`}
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
            aria-label="What to add"
            className="grid gap-2 sm:grid-cols-2"
          >
            {KINDS.map((entry) => (
              <OptionTile
                key={entry.value}
                selected={kind === entry.value}
                onSelect={() => setKind(entry.value)}
              >
                <span className="text-fg text-sm font-medium">
                  {entry.label}
                </span>
                <span className="text-fg-muted text-[0.8125rem]">
                  {entry.text}
                </span>
              </OptionTile>
            ))}
          </div>
          <Field
            label="Name"
            hint="Lowercase letters, digits and underscores."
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
              label="Full access to database"
              hint="Leave empty for a login without access yet."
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
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={flow.planning}>
              {kind === "user" ? "Add user" : "Add database"}
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={kind === "user" ? "Create user" : "Create database"}
      />
    </>
  );
}
