import type { GitProvider } from "~/features/apps/apps";
import type {
  CiRegistry,
  CiSnippet,
  CiTokenKind,
} from "~/features/apps/ci-snippets";
import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { DeployTokenReveal } from "~/features/apps/components/DeployTokenReveal";
import {
  initialCiChoice,
  pullRegistryOf,
} from "~/features/apps/components/pull-registries";
import { RegistryLoginForm } from "~/features/apps/components/RegistryLoginForm";
import { SetupStep } from "~/features/apps/components/SetupStep";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { CopyButton } from "~/ui/CopyButton";

// The four steps of "your CI builds it": where the image goes, the token, the file, the pull login.
export function CiSetup({
  app,
  snippets,
  token,
  onToken,
}: {
  app: AppDetailData;
  snippets: CiSnippet[];
  token: string | null;
  onToken: (token: string) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const initial = initialCiChoice(app);
  const [provider, setProvider] = useState<GitProvider>(initial.provider);
  const [registry, setRegistry] = useState<CiRegistry>(initial.registry);
  const [tokenKind, setTokenKind] = useState<CiTokenKind>("app");
  const pull = pullRegistryOf(provider, registry);
  const snippet = snippets.find(
    (entry) =>
      entry.provider === provider &&
      entry.registry === registry &&
      entry.token === tokenKind,
  );
  const createToken = useMutation(
    trpc.apps.createDeployToken.mutationOptions({
      onSuccess: async (data) => {
        onToken(data.token);
        await queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  useResumeAfterReauth<{ appId: string }>(
    trpc.apps.createDeployToken.mutationKey(),
    createToken.mutate,
    (input) => input.appId === app.id,
  );
  const ownRegistryName =
    provider === "gitlab" ? "GitLab registry" : "GitHub Packages";

  return (
    <ol className="flex flex-col gap-6">
      <SetupStep
        number={1}
        title="Pick your CI and where the image goes"
        description="Your CI builds the image and pushes it to this registry. The app's server then pulls it from there."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-fg-subtle text-caption">CI</span>
            <ChoiceGroup
              id="ci-provider"
              label="CI"
              value={provider}
              onChange={setProvider}
              choices={[
                { value: "github", label: "GitHub Actions" },
                { value: "gitlab", label: "GitLab CI" },
              ]}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-fg-subtle text-caption">Registry</span>
            <ChoiceGroup
              id="ci-registry"
              label="Registry"
              value={registry}
              onChange={setRegistry}
              choices={[
                { value: "own", label: ownRegistryName },
                { value: "dockerhub", label: "Docker Hub" },
              ]}
            />
          </div>
        </div>
      </SetupStep>

      <SetupStep
        number={2}
        title="Create a deploy token"
        description="Your CI sends it to Soroi Deploy to say a new image is ready."
      >
        <ChoiceGroup
          id="ci-token"
          label="Token"
          className="sm:max-w-md"
          value={tokenKind}
          onChange={setTokenKind}
          choices={[
            { value: "app", label: "This app only" },
            { value: "workspace", label: "Several apps" },
          ]}
        />
        {tokenKind === "app" ? (
          <>
            {token ? <DeployTokenReveal token={token} /> : null}
            {app.deployTokenSet ? (
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone="ion">token set</Badge>
                <ManagersOnly>
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost">
                        <KeyRound />
                        Replace token
                      </Button>
                    }
                    title="Replace the deploy token?"
                    description="The old token stops working at once. Update the secret in your CI."
                    confirmLabel="Replace token"
                    tone="danger"
                    onConfirm={() =>
                      createToken
                        .mutateAsync({ appId: app.id })
                        .then(() => undefined)
                    }
                  />
                </ManagersOnly>
              </div>
            ) : (
              <ManagersOnly note="Only owners and admins can create it.">
                <Button
                  variant="primary"
                  className="self-start"
                  loading={createToken.isPending}
                  onClick={() => createToken.mutate({ appId: app.id })}
                >
                  <KeyRound />
                  Create deploy token
                </Button>
              </ManagersOnly>
            )}
          </>
        ) : (
          <p className="text-fg-muted text-sm">
            A workspace token deploys every app it lists, e.g. all apps of a
            monorepo, with one CI secret. Create it in{" "}
            <Link
              to="/settings"
              className="text-fg underline underline-offset-2"
            >
              Settings
            </Link>{" "}
            and include this app. The workflow below names this app in each
            call.
          </p>
        )}
      </SetupStep>

      <SetupStep
        number={3}
        title="Add the workflow file to your repository"
        description={
          snippet ? (
            <>
              Commit it as{" "}
              <code className="text-fg font-mono">{snippet.path}</code>. Every
              push to {app.branch ?? "main"} then builds and deploys.
            </>
          ) : undefined
        }
      >
        {snippet ? (
          <>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <code className="text-fg-muted font-mono text-xs">
                  {snippet.path}
                </code>
                <CopyButton value={snippet.content} label={snippet.path} />
              </div>
              <pre className="bg-canvas/80 rounded-control text-fg max-h-96 overflow-auto p-3 font-mono text-xs leading-5">
                {snippet.content}
              </pre>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-fg text-sm font-medium">
                {provider === "gitlab"
                  ? "Add in GitLab: Settings > CI/CD > Variables"
                  : "Add in GitHub: Settings > Secrets and variables > Actions"}
              </span>
              <ul className="flex flex-col gap-2">
                {snippet.secrets.map((secret) => (
                  <li
                    key={secret.name}
                    className="grid gap-1 text-sm sm:grid-cols-[14rem_1fr]"
                  >
                    <span className="flex items-center gap-2">
                      <code className="text-fg font-mono">{secret.name}</code>
                      <span className="text-fg-subtle text-caption">
                        {secret.kind}
                      </span>
                    </span>
                    <span className="text-fg-muted">{secret.description}</span>
                  </li>
                ))}
              </ul>
            </div>
            <ul className="text-fg-muted flex list-disc flex-col gap-1 pl-5 text-sm">
              {snippet.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </>
        ) : null}
      </SetupStep>

      <SetupStep
        number={4}
        title={`Let the server pull from ${pull.name}`}
        description={`${pull.loginAdvice} This is a read-only login for the app's server, not for your CI.`}
      >
        <RegistryLoginForm key={pull.id} app={app} registry={pull} />
      </SetupStep>
    </ol>
  );
}
