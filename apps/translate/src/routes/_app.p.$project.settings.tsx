import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/projects/components/SettingsPage";
import { getBaseUrl } from "~/platform/base-url";

export const Route = createFileRoute("/_app/p/$project/settings")({
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.apiTokens.list.queryOptions({ project: params.project }),
    );
    // From the loader, so the server and the browser show the same URL in the setup snippets.
    return { baseUrl: getBaseUrl() };
  },
  component: SettingsPage,
});
