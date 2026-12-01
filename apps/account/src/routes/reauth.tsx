import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ReauthPage } from "~/features/session/components/ReauthPage";
import { getReauthOptions } from "~/features/session/functions";
import { safeNext } from "~/features/session/safe-next";

export const Route = createFileRoute("/reauth")({
  validateSearch: z.object({
    next: z.string().optional().transform(safeNext),
  }),
  beforeLoad: async ({ search }) => {
    const options = await getReauthOptions();
    if (!options)
      throw redirect({ to: "/login", search: { next: search.next } });
    return { options };
  },
  head: () => ({ meta: [{ title: "Confirm it is you · Soroi Account" }] }),
  component: ReauthPage,
});
