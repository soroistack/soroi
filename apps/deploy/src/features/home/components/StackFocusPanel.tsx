import type { StackOverview } from "~/features/apps/server/stack-overview";
import type { StackSelection } from "~/features/home/components/stack-selection";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useNow } from "~/features/databases/components/use-now";
import { DatabaseFocusCard } from "~/features/home/components/DatabaseFocusCard";
import { ServerFocusCard } from "~/features/home/components/ServerFocusCard";
import { SystemsOverview } from "~/features/home/components/SystemsOverview";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";

interface StackFocusPanelProps {
  stack: StackOverview;
  selection: StackSelection;
  onSelect: (next: StackSelection) => void;
  onClose: () => void;
}

function deploymentIdOf(result: unknown) {
  if (typeof result !== "object" || result === null) return null;
  const id = (result as Record<string, unknown>).deploymentId;
  return typeof id === "string" ? id : null;
}

// The detail card of the selected planet. On large screens it is a column beside the map and
// lists all systems while nothing is selected. On small screens it is a bottom sheet over the
// page, so the map never moves.
export function StackFocusPanel({
  stack,
  selection,
  onSelect,
  onClose,
}: StackFocusPanelProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const now = useNow();
  const [deployingAppId, setDeployingAppId] = useState<string | null>(null);
  const deploy = usePlannedChange(trpc.apps, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
      const id = deploymentIdOf(result);
      if (id && deployingAppId) {
        await navigate({
          to: "/apps/$appId",
          params: { appId: deployingAppId },
          search: { deployment: id },
        });
      }
    },
  });

  const server = stack.servers.find((entry) => entry.id === selection.focus);
  const database = server
    ? undefined
    : stack.databases.find((entry) => entry.id === selection.focus);
  const open = server !== undefined || database !== undefined;

  return (
    <aside
      id="stack-focus-card"
      aria-labelledby="stack-focus-title"
      className={cn(
        "glass rounded-panel p-5 max-lg:p-4 lg:sticky lg:top-20",
        open
          ? "max-lg:bg-surface-solid max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:max-h-[55dvh] max-lg:overflow-y-auto max-lg:rounded-b-none max-lg:pb-[calc(1rem+env(safe-area-inset-bottom))] max-lg:shadow-[0_-24px_48px_-12px_oklch(0_0_0/0.5)] motion-safe:max-lg:animate-[sheet-up_320ms_var(--ease-out-expo)]"
          : "max-lg:hidden",
      )}
    >
      {server ? (
        <ServerFocusCard
          server={server}
          stack={stack}
          selection={selection}
          now={now}
          deployingAppId={deploy.planning ? deployingAppId : null}
          onDeploy={(appId) => {
            setDeployingAppId(appId);
            void deploy.start({ operation: "app.deploy", input: { appId } });
          }}
          onSelect={onSelect}
          onClose={onClose}
        />
      ) : database ? (
        <DatabaseFocusCard
          database={database}
          stack={stack}
          onSelect={onSelect}
          onClose={onClose}
        />
      ) : (
        <SystemsOverview stack={stack} onSelect={onSelect} />
      )}
      <PlanConfirmDialog change={deploy} confirmLabel="Deploy" />
    </aside>
  );
}
