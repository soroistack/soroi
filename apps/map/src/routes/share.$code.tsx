import { createFileRoute } from "@tanstack/react-router";
import { InvitePage } from "~/features/find/components/InvitePage";
import { inviteOwnerFn } from "~/features/find/functions";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl } from "~/platform/account-links";

// A Soroi Find invite link. Opening it does not use it up; Accept does.
export const Route = createFileRoute("/share/$code")({
  loader: async ({ params, location }) => ({
    owner: await inviteOwnerFn({ data: params.code }),
    session: await getSession(),
    loginUrl: accountLoginUrl(location.href),
  }),
  head: () => ({
    meta: [
      { title: "Location invite · Soroi Find" },
      { name: "referrer", content: "no-referrer" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ShareInvite,
});

function ShareInvite() {
  const { code } = Route.useParams();
  const { owner, session, loginUrl } = Route.useLoaderData();
  return (
    <InvitePage
      code={code}
      owner={owner}
      signedInAs={session?.user.email ?? null}
      loginUrl={loginUrl}
    />
  );
}
