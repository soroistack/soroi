import { useState } from "react";
import { ConfirmDialog } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { SettingsSection } from "~/features/workspaces/components/SettingsSection";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";

export function GitSettings() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: hook } = useSuspenseQuery(trpc.git.webhook.queryOptions());
  const newSecret = useMutation(
    trpc.git.newSecret.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: trpc.git.pathKey() }),
    }),
  );
  const [confirming, setConfirming] = useState(false);

  return (
    <SettingsSection
      title="Git"
      description="An issue lists the commits that name it, like feat: add totals (WEB-12), and the branches they are on. It does not change the status."
    >
      {hook.secret ? (
        <>
          <dl className={`${panel} flex flex-col py-1`}>
            {[
              { name: "Payload URL", value: hook.url },
              { name: "Secret", value: hook.secret },
            ].map((row) => (
              <div key={row.name} className="flex items-center gap-3 px-4 py-2">
                <dt className="text-fg-subtle w-24 shrink-0 text-sm">
                  {row.name}
                </dt>
                <dd className="min-w-0 flex-1 truncate font-mono text-sm">
                  {row.value}
                </dd>
                <CopyButton
                  text={row.value}
                  label={`Copy ${row.name.toLowerCase()}`}
                />
              </div>
            ))}
          </dl>
          <p className="text-fg-muted text-sm">
            In GitHub or Soroi Git, add a webhook to each repository with this
            URL and secret. Pick application/json and only the push event.
          </p>
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => setConfirming(true)}
          >
            New secret
          </Button>
        </>
      ) : (
        <Button
          className="self-start"
          disabled={newSecret.isPending}
          onClick={() => newSecret.mutate()}
        >
          Create webhook
        </Button>
      )}
      <FormError message={newSecret.error?.message ?? ""} />
      {confirming && (
        <ConfirmDialog
          title="Make a new secret?"
          confirmLabel="Make new secret"
          onConfirm={() => newSecret.mutate()}
          onClose={() => setConfirming(false)}
        >
          Webhooks with the old secret stop working until you paste the new one
          into your repositories.
        </ConfirmDialog>
      )}
    </SettingsSection>
  );
}
