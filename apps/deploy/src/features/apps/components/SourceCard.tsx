import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import type { RepoChoice } from "~/features/apps/components/RepoPicker";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Container, GitBranch } from "lucide-react";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { startCommandFitsImages } from "~/features/apps/apps";
import { DeployTokenReveal } from "~/features/apps/components/DeployTokenReveal";
import { RepoPicker } from "~/features/apps/components/RepoPicker";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Switch } from "~/ui/Switch";

function tokenMissing(result: unknown) {
  return (
    typeof result === "object" &&
    result !== null &&
    "sourceMode" in result &&
    result.sourceMode === "image" &&
    "deployTokenSet" in result &&
    result.deployTokenSet === false
  );
}

// Switches between building the repo on the server and running images from CI.
export function SourceCard({ app }: { app: AppDetailData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const { data: connections } = useSuspenseQuery(
    trpc.apps.git.connections.queryOptions(),
  );
  const linked = app.linkedRepo;
  // The kept repository, while its connection still exists.
  const usableRepo =
    linked?.connectionId != null &&
    linked.branch != null &&
    connections.some((entry) => entry.id === linked.connectionId)
      ? linked
      : null;
  const linkedUsable = usableRepo !== null;
  const [repo, setRepo] = useState<RepoChoice>({
    connectionId: linked?.connectionId ?? "",
    repo: linked?.repo ?? "",
    branch: linked?.branch ?? "",
  });
  const createToken = useMutation(
    trpc.apps.createDeployToken.mutationOptions({
      onSuccess: (data) => setToken(data.token),
      onError: (error) => toast.error(error.message),
    }),
  );
  useResumeAfterReauth<{ appId: string }>(
    trpc.apps.createDeployToken.mutationKey(),
    createToken.mutate,
    (input) => input.appId === app.id,
  );
  const change = usePlannedChange(trpc.apps, {
    onExecuted: async ({ result }) => {
      // The deploy hook needs a token. Dokkr makes one now and shows it this once.
      if (tokenMissing(result)) {
        await createToken.mutateAsync({ appId: app.id });
      }
      await queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
    },
  });
  const imageApp = app.sourceMode === "image";
  const startCommand = app.settings.build.startCommand?.trim() ?? "";
  const [keepStartCommand, setKeepStartCommand] = useState(() =>
    startCommandFitsImages(app.settings.build, app.liveBuildKind),
  );

  return (
    <Card
      title="Source"
      description={
        imageApp
          ? "Your CI builds the image and sends it to Soroi Deploy's deploy hook. Nothing builds on the server."
          : `Soroi Deploy builds ${app.git?.repo ?? "the repository"} on the server for every deploy.`
      }
    >
      {token ? (
        <div className="flex flex-col gap-2">
          <DeployTokenReveal token={token} />
          <p className="text-fg-muted text-[0.8125rem]">
            Then commit a workflow from the{" "}
            <Link
              to="/apps/$appId"
              params={{ appId: app.id }}
              search={{ tab: "ci" }}
              className="text-fg underline underline-offset-2"
            >
              CI tab
            </Link>
            .
          </p>
        </div>
      ) : null}
      {imageApp ? (
        <div className="flex flex-col gap-3">
          {linkedUsable ? null : <RepoPicker value={repo} onChange={setRepo} />}
          <ConfirmDialog
            trigger={
              <Button
                variant="secondary"
                className="self-start"
                loading={change.planning}
                disabled={
                  !linkedUsable &&
                  (!repo.connectionId || !repo.repo || !repo.branch)
                }
              >
                <GitBranch />
                {usableRepo
                  ? `Build ${usableRepo.repo} on the server`
                  : "Build this repository on the server"}
              </Button>
            }
            title="Build on the server from git?"
            description="Every deploy builds the branch on the app's server again. Nothing restarts now: the running version keeps serving until the next deploy."
            confirmLabel="Build from git"
            onConfirm={() =>
              change
                .start({
                  operation: "app.change_source",
                  input: {
                    appId: app.id,
                    source: linkedUsable
                      ? { kind: "git" }
                      : {
                          kind: "git",
                          connectionId: repo.connectionId,
                          repo: repo.repo,
                          branch: repo.branch,
                        },
                  },
                })
                .then(() => undefined)
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {startCommand ? (
            <div className="flex flex-col gap-1">
              <Switch
                checked={keepStartCommand}
                onCheckedChange={setKeepStartCommand}
                label="Keep the start command for CI images"
              />
              <p className="text-fg-subtle text-caption">
                {keepStartCommand
                  ? `${startCommand} replaces the CMD of every image.`
                  : `Each image runs its own CMD. Switching back to git restores ${startCommand}.`}
              </p>
            </div>
          ) : null}
          <ConfirmDialog
            trigger={
              <Button
                variant="secondary"
                className="self-start"
                loading={change.planning || createToken.isPending}
              >
                <Container />
                Run images from CI instead
              </Button>
            }
            title="Run images from CI?"
            description="For apps too heavy to build on this server. Pushes stop deploying; your CI builds the image and sends it to Soroi Deploy. Nothing restarts now. Soroi Deploy keeps the repository link, so switching back is one step."
            confirmLabel="Run images from CI"
            onConfirm={() =>
              change
                .start({
                  operation: "app.change_source",
                  input: {
                    appId: app.id,
                    source: {
                      kind: "image",
                      ...(startCommand
                        ? { startCommand: keepStartCommand ? "keep" : "clear" }
                        : {}),
                    },
                  },
                })
                .then(() => undefined)
            }
          />
        </div>
      )}
      <PlanConfirmDialog change={change} confirmLabel="Change source" />
    </Card>
  );
}
