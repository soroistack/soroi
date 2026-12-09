import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { GitBranch, Unplug } from "lucide-react";
import { toast } from "sonner";
import { GitConnectButtons } from "~/features/apps/components/GitConnectButtons";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { GlassPanel } from "~/ui/GlassPanel";

const NAMES = { github: "GitHub", gitlab: "GitLab" } as const;

// The banner that asks for a git connection, or the connected accounts once there are some.
export function GitConnections() {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: connections } = useSuspenseQuery(
    trpc.apps.git.connections.queryOptions(),
  );
  const { data: providers } = useSuspenseQuery(
    trpc.apps.git.providers.queryOptions(),
  );
  const disconnect = useMutation(
    trpc.apps.git.disconnect.mutationOptions({
      onSuccess: async () => {
        toast.success("Disconnected.");
        await queryClient.invalidateQueries({
          queryKey: trpc.apps.git.pathKey(),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const missing = (["github", "gitlab"] as const).filter(
    (provider) => !connections.some((entry) => entry.provider === provider),
  );
  const noneConfigured =
    !providers.github.configured && !providers.gitlab.configured;

  if (connections.length === 0) {
    return (
      <GlassPanel className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex max-w-[60ch] flex-col gap-1">
          <h2 className="text-fg text-base font-semibold">
            {t("apps.gitConnections.connectYourCode")}
          </h2>
          <p className="text-fg-muted text-sm">
            {noneConfigured
              ? t("apps.gitConnections.githubAndGitlabAre")
              : t("apps.gitConnections.soroiDeployDeploysEvery")}
          </p>
        </div>
        <GitConnectButtons variant="primary" />
      </GlassPanel>
    );
  }

  return (
    <section
      aria-label={t("apps.gitConnections.gitConnections")}
      className="flex flex-wrap items-center gap-2 text-sm"
    >
      <span className="text-fg-muted">
        {t("apps.gitConnections.connected")}
      </span>
      {connections.map((connection) => (
        <span
          key={connection.id}
          className="border-line bg-raised/40 rounded-control inline-flex h-8 items-center gap-2 border pr-1 pl-3"
        >
          <GitBranch className="text-ion size-3.5" aria-hidden />
          <span className="text-fg">{NAMES[connection.provider]}</span>
          <span className="text-fg-muted font-mono text-xs">
            {connection.accountLogin}
          </span>
          <ConfirmDialog
            trigger={
              <button
                type="button"
                aria-label={t("apps.gitConnections.disconnectLabel", {
                  provider: NAMES[connection.provider],
                  account: connection.accountLogin,
                })}
                className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-6 cursor-pointer place-items-center"
              >
                <Unplug className="size-3.5" />
              </button>
            }
            title={t("apps.gitConnections.disconnectTitle", {
              provider: NAMES[connection.provider],
              account: connection.accountLogin,
            })}
            description={t("apps.gitConnections.soroiDeployStopsSeeing")}
            confirmLabel={t("apps.gitConnections.disconnect")}
            tone="danger"
            onConfirm={() =>
              disconnect
                .mutateAsync({ connectionId: connection.id })
                .then(() => undefined)
            }
          />
        </span>
      ))}
      {missing.length > 0 ? (
        <GitConnectButtons providers={missing} size="sm" />
      ) : null}
      {missing.length === 0 && providers.github.installUrl ? (
        <a
          href={providers.github.installUrl}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          {t("apps.gitConnections.chooseGithubRepos")}
        </a>
      ) : null}
    </section>
  );
}
