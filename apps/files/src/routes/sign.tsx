import { createFileRoute, redirect } from "@tanstack/react-router";
import { SignHandoffPage } from "~/features/browser/components/SignHandoffPage";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

type Search = { path: string };

// Burrow opens this page to send a file in Soroi Files to Soroi Sign. The desktop app has only a
// Files token, so the browser session makes the copy.
export const Route = createFileRoute("/sign")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    path: typeof search.path === "string" ? search.path : "",
  }),
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    if (!session.workspace) throw redirect({ href: accountUrl("/welcome") });
  },
  loaderDeps: ({ search }) => ({ path: search.path }),
  loader: ({ context, deps }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.nodes.byPath.queryOptions({ path: deps.path }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [
      { title: `Sign ${loaderData?.item.name ?? "a file"} · Soroi Files` },
    ],
  }),
  component: SignHandoffPage,
});
