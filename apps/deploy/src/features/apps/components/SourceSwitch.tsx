import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import type { RepoChoice } from "~/features/apps/components/RepoPicker";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Container, GitBranch } from "lucide-react";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { startCommandFitsImages } from "~/features/apps/apps";
import { RepoPicker } from "~/features/apps/components/RepoPicker";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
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

// Switches the app to the other deploy method. Nothing restarts until the next deploy.
export function SourceSwitch({
  app,
  onToken,
}: {
  app: AppDetailData;
  onToken: (token: string) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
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
      onSuccess: (data) => onToken(data.token),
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
      // The deploy hook needs a token. Soroi Deploy makes one now and shows it this once.
      if (tokenMissing(result)) {
        await createToken.mutateAsync({ appId: app.id });
      }
      await queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
    },
  });
  const startCommand = app.settings.build.startCommand?.trim() ?? "";
  const [keepStartCommand, setKeepStartCommand] = useState(() =>
    startCommandFitsImages(app.settings.build, app.liveBuildKind),
  );

  return (
    <div className="flex flex-col gap-3">
      {app.sourceMode === "image" ? (
        <>
          {linkedUsable ? (
            <p className="text-fg-muted text-sm">
              Soroi Deploy builds{" "}
              <span className="text-fg font-mono">{usableRepo.repo}</span> (
              {usableRepo.branch}) on every push. Remove the Soroi Deploy
              workflow from your CI too, or it keeps deploying its own images.
            </p>
          ) : (
            <RepoPicker value={repo} onChange={setRepo} />
          )}
          <ConfirmDialog
            trigger={
              <Button
                variant="primary"
                className="self-start"
                loading={change.planning}
                disabled={
                  !linkedUsable &&
                  (!repo.connectionId || !repo.repo || !repo.branch)
                }
              >
                <GitBranch />
                Switch to Soroi builds
              </Button>
            }
            title="Let Soroi Deploy build this app?"
            description="Every push to the branch builds on the app's server. Nothing restarts now: the running version keeps serving until the next deploy."
            confirmLabel="Switch"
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
        </>
      ) : (
        <>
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
                  : `Each image runs its own CMD. Switching back restores ${startCommand}.`}
              </p>
            </div>
          ) : null}
          <ConfirmDialog
            trigger={
              <Button
                variant="primary"
                className="self-start"
                loading={change.planning || createToken.isPending}
              >
                <Container />
                Switch to CI builds
              </Button>
            }
            title="Let your CI build this app?"
            description="Pushes stop building on the server. Your CI builds the image and sends it to Soroi Deploy. Nothing restarts now. The repository link stays, so switching back is one step."
            confirmLabel="Switch"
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
        </>
      )}
      <PlanConfirmDialog change={change} confirmLabel="Switch" />
    </div>
  );
}
