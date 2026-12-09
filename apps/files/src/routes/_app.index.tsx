import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { MyFilesPage } from "~/features/browser/components/MyFilesPage";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : Promise.all([
          context.queryClient.ensureQueryData(
            context.trpc.nodes.myFiles.queryOptions(),
          ),
          context.queryClient.ensureQueryData(
            context.trpc.nodes.usage.queryOptions(),
          ),
        ]),
  head: ({ match }) =>
    match.context.landing
      ? landingHead("files", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "My files · Soroi Files" }] },
  component: MyFilesPage,
});
