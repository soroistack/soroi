import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { z } from "zod/v4";
import { AppList } from "~/features/apps/components/AppList";
import { useTRPC } from "~/platform/trpc-client";

export const Route = createFileRoute("/_app/apps/")({
  // GitHub and GitLab send the person back here after connecting.
  validateSearch: z.object({
    connected: z.enum(["github", "gitlab"]).optional().catch(undefined),
    gitError: z.string().max(500).optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "Apps · Orbit" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.apps.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.apps.git.connections.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.apps.git.providers.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

const NAMES = { github: "GitHub", gitlab: "GitLab" } as const;

function RouteComponent() {
  const { connected, gitError } = Route.useSearch();
  const navigate = Route.useNavigate();
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!connected && !gitError) return;
    if (connected) {
      toast.success(
        `${NAMES[connected]} is connected. Pick a repo in New app.`,
      );
      void queryClient.invalidateQueries({ queryKey: trpc.apps.git.pathKey() });
    }
    if (gitError) toast.error(gitError);
    void navigate({ search: {}, replace: true });
  }, [connected, gitError, navigate, queryClient, trpc]);

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <AppList />
    </main>
  );
}
