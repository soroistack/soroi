import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { WorkbookList } from "~/features/workbooks/components/WorkbookList";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    if (context.landing) return;
    await context.queryClient.ensureQueryData(
      context.trpc.workbooks.list.queryOptions(),
    );
  },
  head: ({ match }) =>
    match.context.landing
      ? landingHead("sheets", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Soroi Sheets" }] },
  component: WorkbookList,
});
