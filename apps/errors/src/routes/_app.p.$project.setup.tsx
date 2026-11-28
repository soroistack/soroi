import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { SetupPage } from "~/features/setup/components/SetupPage";

export const Route = createFileRoute("/_app/p/$project/setup")({
  validateSearch: z.object({ guide: z.string().optional().catch(undefined) }),
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.docs.localPackages.queryOptions(),
    ),
  component: SetupPage,
});
