import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ComputerPage } from "~/features/mcp/components/ComputerPage";
import { getComputerPage } from "~/features/mcp/functions";

// A computer opens this page when the person turns on agent access there. key is a hash, not the key.
export const Route = createFileRoute("/computer")({
  validateSearch: z.object({
    key: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .catch(""),
    name: z.string().trim().min(1).max(60).catch("Computer"),
  }),
  loader: async ({ location }) => {
    const page = await getComputerPage();
    if (!page.signedIn) {
      throw redirect({ to: "/login", search: { next: location.href } });
    }
    return page;
  },
  head: () => ({ meta: [{ title: "Connect a computer · Soroi Account" }] }),
  component: ComputerPage,
});
