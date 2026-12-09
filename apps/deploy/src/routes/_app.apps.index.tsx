import { createFileRoute } from "@tanstack/react-router";
import { X } from "lucide-react";
import { z } from "zod/v4";
import { AppList } from "~/features/apps/components/AppList";
import { pageTitle } from "~/features/i18n/page-title";
import { useT } from "~/features/i18n/use-t";
import { Alert } from "~/ui/Alert";
import { IconButton } from "~/ui/IconButton";

export const Route = createFileRoute("/_app/apps/")({
  // GitHub and GitLab send the person back here after connecting.
  validateSearch: z.object({
    connected: z.enum(["github", "gitlab"]).optional().catch(undefined),
    gitError: z.string().max(500).optional().catch(undefined),
  }),
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.apps") }],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.apps.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.dokkrHost.app.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.apps.git.connections.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.apps.git.providers.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.apps.limitSuggestions.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

const NAMES = { github: "GitHub", gitlab: "GitLab" } as const;

// The note after connecting renders on the server from the URL. Closing it clears the URL.
function RouteComponent() {
  const t = useT();
  const { connected, gitError } = Route.useSearch();
  const navigate = Route.useNavigate();
  const dismiss = () => void navigate({ search: {}, replace: true });

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      {connected || gitError ? (
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <Alert tone={gitError ? "danger" : "info"}>
              {gitError ??
                t("routes.appsIndex.gitConnected", {
                  provider: connected ? NAMES[connected] : "",
                })}
            </Alert>
          </div>
          <IconButton
            label={t("routes.appsIndex.dismiss")}
            icon={<X />}
            onClick={dismiss}
          />
        </div>
      ) : null}
      <AppList />
    </main>
  );
}
