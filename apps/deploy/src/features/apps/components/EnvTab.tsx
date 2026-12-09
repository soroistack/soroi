import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { envKeySchema, envValueSchema } from "~/features/apps/apps";
import { EnvPasteCard } from "~/features/apps/components/EnvPasteCard";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// Names only. Values go in once and are never shown again, not even here.
export function EnvTab({ app }: { app: AppDetailData }) {
  const format = useFormat();
  const t = useT();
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
        const names = format.list(Object.keys(input.vars));
        toast.success(t("apps.envTab.saved", { names }));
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
        title={t("apps.envTab.environmentVariables")}
        description={t("apps.envTab.yourAppReadsThem")}
      >
        {app.env.length === 0 ? (
          <p className="text-fg-muted text-sm">
            {t("apps.envTab.noVariablesYetAdd")}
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
                  <Badge tone="ion">{t("apps.envTab.set")}</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-fg-subtle hidden text-xs sm:inline">
                    {t("apps.envTab.changed", {
                      timeAgo: format.ago(entry.updatedAt, now),
                    })}
                  </span>
                  <ConfirmDialog
                    trigger={
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t("apps.envTab.removeKey", {
                          key: entry.key,
                        })}
                      >
                        <Trash2 />
                      </Button>
                    }
                    title={t("apps.envTab.removeKeyTitle", { key: entry.key })}
                    description={t("apps.envTab.theAppKeepsThe")}
                    confirmLabel={t("apps.envTab.removeVariable")}
                    tone="danger"
                    onConfirm={async () => {
                      await unset.start({
                        operation: "app.unset_env",
                        input: { appId: app.id, keys: [entry.key] },
                      });
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="flex flex-col gap-4">
        <Card
          title={
            replacing
              ? t("apps.envTab.replaceKey", { key: normalizedKey })
              : t("apps.envTab.addAVariable")
          }
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <Field
              label={t("apps.envTab.name")}
              error={showErrors ? keyError : undefined}
            >
              <Input
                mono
                autoComplete="off"
                spellCheck={false}
                placeholder={t("apps.envTab.databaseUrl")}
                value={key}
                onChange={(event) => setKey(event.target.value)}
              />
            </Field>
            <Field
              label={t("apps.envTab.value")}
              hint={t("apps.envTab.hiddenAsYouType")}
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
            <Button type="submit" variant="primary" loading={setEnv.isPending}>
              {replacing
                ? t("apps.envTab.replaceValue")
                : t("apps.envTab.addVariable")}
            </Button>
          </form>
        </Card>
        <EnvPasteCard appId={app.id} />
      </div>
      <PlanConfirmDialog
        change={unset}
        confirmLabel={t("apps.envTab.removeVariable")}
      />
    </div>
  );
}
