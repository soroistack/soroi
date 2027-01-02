import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ImportPage } from "~/features/import/components/ImportPage";

export const Route = createFileRoute("/_app/import")({
  validateSearch: z.object({ vault: z.uuid().optional().catch(undefined) }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.e2e.account.get.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.e2e.sync.pull.queryOptions({}),
      ),
    ]),
  head: () => ({ meta: [{ title: "Import passwords · Soroi Secrets" }] }),
  component: ImportPage,
});
