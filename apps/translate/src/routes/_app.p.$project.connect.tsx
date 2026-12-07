import { createFileRoute } from "@tanstack/react-router";
import { ConnectPage } from "~/features/projects/components/ConnectPage";
import { getBaseUrl } from "~/platform/base-url";

export const Route = createFileRoute("/_app/p/$project/connect")({
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.apiTokens.list.queryOptions({ project: params.project }),
    );
    return { baseUrl: getBaseUrl() };
  },
  component: ConnectPage,
});
