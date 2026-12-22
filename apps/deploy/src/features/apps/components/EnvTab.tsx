import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { envKeySchema, envValueSchema } from "~/features/apps/apps";
import { EnvPasteCard } from "~/features/apps/components/EnvPasteCard";
import { useNow } from "~/features/databases/components/use-now";
import { timeAgo } from "~/features/databases/database-status";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// Names only. Values go in once and are never shown again, not even here.
export function EnvTab({ app }: { app: AppDetailData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const now = useNow();
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.apps.get.queryKey({ id: app.id }),
    });
  const setEnv = useMutation(
    trpc.apps.setEnv.mutationOptions({
      onSuccess: async (_, input) => {
        const names = Object.keys(input.vars).join(", ");
        toast.success(`Saved ${names}. Deploy to use it.`);
        setKey("");
        setValue("");
        setShowErrors(false);
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const unset = usePlannedChange(trpc.apps, { onExecuted: refresh });

  const normalizedKey = key.trim().toUpperCase();
  const keyError =
    envKeySchema.safeParse(normalizedKey).error?.issues[0]?.message;
  const valueError = envValueSchema.safeParse(value).error?.issues[0]?.message;
  const replacing = app.env.some((entry) => entry.key === normalizedKey);

  function save() {
    setShowErrors(true);
    if (keyError || valueError) return;
    setEnv.mutate({ appId: app.id, vars: { [normalizedKey]: value } });
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card
        title="Environment variables"
        description="Your app reads them at run time. Changes take effect with the next deploy."
      >
        {app.env.length === 0 ? (
          <p className="text-fg-muted text-sm">
            No variables yet. Add DATABASE_URL, API keys and other settings
            here, not in your repo.
          </p>
        ) : (
          <ul className="border-line rounded-control divide-line divide-y border">
            {app.env.map((entry) => (
              <li
                key={entry.key}
                className="flex items-center justify-between gap-3 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <KeyRound aria-hidden className="text-fg-subtle size-4" />
                  <span className="text-fg truncate font-mono text-sm">
                    {entry.key}
                  </span>
                  <Badge tone="ion">set</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-fg-subtle hidden text-xs sm:inline">
                    changed {timeAgo(entry.updatedAt, now)}
                  </span>
                  <ManagersOnly>
                    <ConfirmDialog
                      trigger={
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove ${entry.key}`}
                        >
                          <Trash2 />
                        </Button>
                      }
                      title={`Remove ${entry.key}?`}
                      description="The app keeps the old value until its next deploy. Soroi Deploy cannot show or restore the value."
                      confirmLabel="Remove variable"
                      tone="danger"
                      onConfirm={async () => {
                        await unset.start({
                          operation: "app.unset_env",
                          input: { appId: app.id, keys: [entry.key] },
                        });
                      }}
                    />
                  </ManagersOnly>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ManagersOnly note="Only owners and admins can change variables.">
        <div className="flex flex-col gap-4">
          <Card
            title={replacing ? `Replace ${normalizedKey}` : "Add a variable"}
          >
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
            >
              <Field label="Name" error={showErrors ? keyError : undefined}>
                <Input
                  mono
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="DATABASE_URL"
                  value={key}
                  onChange={(event) => setKey(event.target.value)}
                />
              </Field>
              <Field
                label="Value"
                hint="Hidden as you type. One line only: line breaks are not allowed."
                error={showErrors ? valueError : undefined}
              >
                <Input
                  mono
                  type="password"
                  autoComplete="new-password"
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                />
              </Field>
              <Button
                type="submit"
                variant="primary"
                loading={setEnv.isPending}
              >
                {replacing ? "Replace value" : "Add variable"}
              </Button>
            </form>
          </Card>
          <EnvPasteCard appId={app.id} />
        </div>
      </ManagersOnly>
      <PlanConfirmDialog change={unset} confirmLabel="Remove variable" />
    </div>
  );
}
