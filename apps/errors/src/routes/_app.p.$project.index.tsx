import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { InboxPage } from "~/features/issues/components/InboxPage";
import { ISSUE_TABS } from "~/features/issues/issue-tabs";

const searchSchema = z.object({
  tab: z.enum(ISSUE_TABS).optional().catch(undefined),
  q: z.string().optional().catch(undefined),
  env: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_app/p/$project/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ context, params, deps }) =>
    context.queryClient.ensureQueryData(
      context.trpc.issues.list.queryOptions({
        project: params.project,
        tab: deps.tab ?? "inbox",
        query: deps.q,
        environment: deps.env,
      }),
    ),
  component: InboxPage,
});
