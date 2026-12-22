import { createFileRoute } from "@tanstack/react-router";
import { JoinPage } from "~/features/invites/components/JoinPage";
import { sessionQuery } from "~/features/session/functions";

export const Route = createFileRoute("/join/$token")({
  loader: async ({ context, params }) => {
    const [session, link] = await Promise.all([
      context.queryClient.ensureQueryData(sessionQuery),
      context.queryClient.ensureQueryData(
        context.trpc.invites.readLink.queryOptions({ token: params.token }),
      ),
    ]);
    return { email: session?.user.email ?? null, link };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData?.link
          ? `Join ${loaderData.link.groupName} · Soroi Split`
          : "Invite · Soroi Split",
      },
      { name: "referrer", content: "no-referrer" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { token } = Route.useParams();
  const { email, link } = Route.useLoaderData();
  return <JoinPage token={token} email={email} link={link} />;
}
