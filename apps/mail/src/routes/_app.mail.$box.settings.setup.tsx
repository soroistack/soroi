import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ALL_BOXES, boxName, boxNumber } from "~/features/mailbox/box-name";
import { SetupPage } from "~/features/mailbox/components/SetupPage";
import { GOOGLE_RESULTS } from "~/features/mailbox/google-results";

const results = Object.keys(GOOGLE_RESULTS) as (keyof typeof GOOGLE_RESULTS)[];

export const Route = createFileRoute("/_app/mail/$box/settings/setup")({
  validateSearch: z.object({
    google: z.enum(results).optional().catch(undefined),
  }),
  loader: async ({ context: { queryClient, trpc }, params }) => {
    const box = boxNumber(params.box);
    if (box === ALL_BOXES) {
      const boxes = await queryClient.ensureQueryData(
        trpc.mailbox.list.queryOptions(),
      );
      const next = boxes.find((item) => !item.sends) ?? boxes[0]!;
      throw redirect({
        to: "/mail/$box/settings/setup",
        params: { box: boxName(next.box) },
        replace: true,
      });
    }
    await Promise.all([
      queryClient.ensureQueryData(trpc.mailbox.setup.queryOptions({ box })),
      queryClient.ensureQueryData(trpc.mailbox.storage.queryOptions({ box })),
      queryClient.ensureQueryData(trpc.imports.list.queryOptions({ box })),
    ]);
  },
  head: () => ({ meta: [{ title: "Gmail setup · Soroi Mail" }] }),
  component: SetupPage,
});
