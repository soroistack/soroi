import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { AllIssuesPage } from "~/features/issues/components/AllIssuesPage";
import { ISSUE_TABS } from "~/features/issues/issue-tabs";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

const searchSchema = z.object({
  tab: z.enum(ISSUE_TABS).optional().catch(undefined),
  q: z.string().optional().catch(undefined),
  env: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_app/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    !context.viewer
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.issues.listAll.queryOptions({
            tab: deps.tab ?? "inbox",
            query: deps.q,
            environment: deps.env,
          }),
        ),
  head: ({ match }) => {
    if (match.context.viewer)
      return {
        meta: [{ title: "Latest errors and bug reports · Soroi Monitor" }],
      };
    const { meta, links } = landingHead("monitor", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: AllIssuesPage,
});
