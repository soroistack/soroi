import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { DEFAULT_REGISTRY_HOST } from "~/features/apps/apps";
import { DeployTokenReveal } from "~/features/apps/components/DeployTokenReveal";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { CopyButton } from "~/ui/CopyButton";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Tabs } from "~/ui/Tabs";

// "Your own CI": a deploy token shown once, pull credentials, and copyable workflow files.
export function CiTab({ app }: { app: AppDetailData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [host, setHost] = useState(app.registry.host ?? DEFAULT_REGISTRY_HOST);
  const [username, setUsername] = useState(app.registry.user ?? "");
  const [password, setPassword] = useState("");
  const { data: snippets } = useSuspenseQuery(
    trpc.apps.ciSnippets.queryOptions({ appId: app.id }),
  );
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
  const createToken = useMutation(
    trpc.apps.createDeployToken.mutationOptions({
      onSuccess: async (data) => {
        setToken(data.token);
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  useResumeAfterReauth<{ appId: string }>(
    trpc.apps.createDeployToken.mutationKey(),
    createToken.mutate,
    (input) => input.appId === app.id,
  );
  const registry = useMutation(
    trpc.apps.setRegistryCredentials.mutationOptions({
      onSuccess: async (_, input) => {
        toast.success(
          input.action === "set"
            ? "Registry login saved."
            : "Registry login removed.",
        );
        setPassword("");
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card
          title="Deploy token"
          description="Your CI sends it to Soroi Deploy's deploy hook. Store it as a CI secret named SOROI_DEPLOY_TOKEN."
          actions={
            app.deployTokenSet ? <Badge tone="ion">set</Badge> : undefined
          }
        >
          {token ? <DeployTokenReveal token={token} /> : null}
          {app.deployTokenSet ? (
            <ConfirmDialog
              trigger={
                <Button variant="secondary" className="self-start">
                  <KeyRound />
                  Replace token
                </Button>
              }
              title="Replace the deploy token?"
              description="The old token stops working at once. Update the secret in your CI."
              confirmLabel="Replace token"
              tone="danger"
              onConfirm={() =>
                createToken.mutateAsync({ appId: app.id }).then(() => undefined)
              }
            />
          ) : (
            <Button
              variant="primary"
              className="self-start"
              loading={createToken.isPending}
              onClick={() => createToken.mutate({ appId: app.id })}
            >
              <KeyRound />
              Create deploy token
            </Button>
          )}
        </Card>

        <Card
          title="Registry login"
          description="The server pulls your image from its registry. A private repository's image is private too, so the server needs a login to pull it. For GitHub (ghcr.io): your GitHub username and a classic token with only the read:packages permission. Public images need no login. Soroi Deploy stores the password encrypted and never shows it."
          actions={
            app.registry.passwordSet ? <Badge tone="ion">set</Badge> : undefined
          }
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!host.trim() || !username.trim() || !password) return;
              registry.mutate({
                action: "set",
                appId: app.id,
                host: host.trim(),
                username: username.trim(),
                password,
              });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Registry"
                hint="Soroi Deploy sends this login to no other registry."
              >
                <Input
                  mono
                  autoComplete="off"
                  value={host}
                  onChange={(event) => setHost(event.target.value)}
                />
              </Field>
              <Field label="Username">
                <Input
                  mono
                  autoComplete="off"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                />
              </Field>
              <Field label="Password or token">
                <Input
                  mono
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                variant="secondary"
                loading={registry.isPending}
                disabled={!host.trim() || !username.trim() || !password}
              >
                Save login
              </Button>
              {app.registry.passwordSet ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    registry.mutate({ action: "clear", appId: app.id })
                  }
                >
                  Remove login
                </Button>
              ) : null}
            </div>
          </form>
        </Card>
      </div>

      <Card
        title="Workflow files"
        description="Build and push the image in your CI, then call Soroi Deploy. Commit one of these to your repo. The workspace token versions use one CI token from Settings for several apps and name this app in the call."
      >
        <Tabs
          tabs={[
            ...snippets.snippets.map((snippet) => ({
              snippet,
              value: snippet.provider,
              label: snippet.title,
            })),
            ...snippets.workspaceSnippets.map((snippet) => ({
              snippet,
              value: `${snippet.provider}-workspace`,
              label: `${snippet.title}, workspace token`,
            })),
          ].map(({ snippet, value, label }) => ({
            value,
            label,
            content: (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <code className="text-fg-muted font-mono text-xs">
                    {snippet.path}
                  </code>
                  <CopyButton value={snippet.content} label={snippet.path} />
                </div>
                <pre className="bg-canvas/80 border-line rounded-control text-fg max-h-96 overflow-auto border p-3 font-mono text-xs leading-5">
                  {snippet.content}
                </pre>
                <ul className="text-fg-muted flex flex-col gap-1 text-[0.8125rem]">
                  {snippet.secrets.map((secret) => (
                    <li key={secret.name}>
                      Add the CI secret{" "}
                      <code className="text-fg font-mono">{secret.name}</code>:{" "}
                      {secret.description}
                    </li>
                  ))}
                  {snippet.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            ),
          }))}
        />
      </Card>
    </div>
  );
}
