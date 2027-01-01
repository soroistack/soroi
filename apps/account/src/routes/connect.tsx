import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ConsentPage } from "~/features/mcp/components/ConsentPage";
import { getConsent } from "~/features/mcp/functions";

// /oauth/authorize sends a signed-in person here to allow or refuse an MCP agent.
export const Route = createFileRoute("/connect")({
  validateSearch: z.object({ consent_code: z.string().catch("") }),
  loaderDeps: ({ search }) => ({ consentCode: search.consent_code }),
  loader: async ({ deps, location }) => {
    const page = await getConsent({ data: { consentCode: deps.consentCode } });
    if (!page.signedIn) {
      throw redirect({ to: "/login", search: { next: location.href } });
    }
    if (page.consent.ok && !page.recent) {
      throw redirect({ to: "/reauth", search: { next: location.href } });
    }
    return page;
  },
  head: () => ({ meta: [{ title: "Connect an agent · Soroi Account" }] }),
  component: ConsentPage,
});
