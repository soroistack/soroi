import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { CiTokenAppPicker } from "~/features/apps/components/CiTokenAppPicker";
import { CiTokenRow } from "~/features/apps/components/CiTokenRow";
import { DeployTokenReveal } from "~/features/apps/components/DeployTokenReveal";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// Workspace CI tokens: one CI secret for many apps, each token limited to the apps it lists.
export function CiTokensCard() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.apps.ciTokens.queryOptions());
  const imageApps = data.apps
    .filter((app) => app.sourceMode === "image")
    .map((app) => app.id);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [appIds, setAppIds] = useState(imageApps);
  const [token, setToken] = useState<string | null>(null);
  const create = useMutation(
    trpc.apps.createCiToken.mutationOptions({
      onSuccess: async (created) => {
        setToken(created.token);
        setOpen(false);
        await queryClient.invalidateQueries({
          queryKey: trpc.apps.ciTokens.queryKey(),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  useResumeAfterReauth<{ name: string; appIds: string[] }>(
    trpc.apps.createCiToken.mutationKey(),
    create.mutate,
  );

  return (
    <Card
      title="CI deploy tokens"
      description="One token for several apps, e.g. a monorepo's workflow. CI names the app in each call, and the token deploys only the apps it lists. Each app's own deploy token keeps working."
    >
      {token ? (
        <DeployTokenReveal token={token} secretName="SOROI_WORKSPACE_TOKEN" />
      ) : null}
      {data.tokens.length > 0 ? (
        <ul className="divide-line flex flex-col divide-y">
          {data.tokens.map((row) => (
            <CiTokenRow key={row.id} token={row} apps={data.apps} />
          ))}
        </ul>
      ) : null}
      <ManagersOnly note="Only owners and admins can make and revoke tokens.">
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (next) {
              setName("");
              setAppIds(imageApps);
            }
          }}
          trigger={
            <Button
              variant="secondary"
              className="self-start"
              disabled={data.apps.length === 0}
            >
              <KeyRound />
              New CI token
            </Button>
          }
          title="New CI deploy token"
          description="Soroi Deploy shows the token once. Store it as the CI secret SOROI_WORKSPACE_TOKEN."
          footer={
            <Button
              variant="primary"
              loading={create.isPending}
              disabled={!name.trim() || appIds.length === 0}
              onClick={() => create.mutate({ name: name.trim(), appIds })}
            >
              Create token
            </Button>
          }
        >
          <Field label="Name" hint="Where it is used, e.g. the repository.">
            <Input
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <CiTokenAppPicker
            apps={data.apps}
            value={appIds}
            onChange={setAppIds}
          />
        </Dialog>
      </ManagersOnly>
    </Card>
  );
}
