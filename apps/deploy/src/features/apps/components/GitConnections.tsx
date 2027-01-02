import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { GitBranch, Unplug } from "lucide-react";
import { toast } from "sonner";
import { GitConnectButtons } from "~/features/apps/components/GitConnectButtons";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { GlassPanel } from "~/ui/GlassPanel";

const NAMES = { github: "GitHub", gitlab: "GitLab" } as const;

// The banner that asks for a git connection, or the connected accounts once there are some.
export function GitConnections() {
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
          <h2 className="text-fg text-base font-semibold">Connect your code</h2>
          <p className="text-fg-muted text-sm">
            {noneConfigured
              ? "GitHub and GitLab are not set up on this Soroi Deploy yet. You can still deploy images from your own CI."
              : "Soroi Deploy deploys every push to your branch. Connect GitHub or GitLab once and pick repos when you add apps. Nothing changes in your repo."}
          </p>
        </div>
        <ManagersOnly note="An owner or admin can connect them.">
          <GitConnectButtons variant="primary" />
        </ManagersOnly>
      </GlassPanel>
    );
  }

  return (
    <section
      aria-label="Git connections"
      className="flex flex-wrap items-center gap-2 text-sm"
    >
      <span className="text-fg-muted">Connected:</span>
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
          <ManagersOnly>
            <ConfirmDialog
              trigger={
                <button
                  type="button"
                  aria-label={`Disconnect ${NAMES[connection.provider]} ${connection.accountLogin}`}
                  className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-6 cursor-pointer place-items-center"
                >
                  <Unplug className="size-3.5" />
                </button>
              }
              title={`Disconnect ${NAMES[connection.provider]} ${connection.accountLogin}?`}
              description="Soroi Deploy stops seeing these repos. Apps that deploy from them must be deleted first."
              confirmLabel="Disconnect"
              tone="danger"
              onConfirm={() =>
                disconnect
                  .mutateAsync({ connectionId: connection.id })
                  .then(() => undefined)
              }
            />
          </ManagersOnly>
        </span>
      ))}
      <ManagersOnly>
        {missing.length > 0 ? (
          <GitConnectButtons providers={missing} size="sm" />
        ) : null}
        {missing.length === 0 && providers.github.installUrl ? (
          <a
            href={providers.github.installUrl}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            Choose GitHub repos
          </a>
        ) : null}
      </ManagersOnly>
    </section>
  );
}
