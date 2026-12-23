import { createFileRoute } from "@tanstack/react-router";
import { UnsubscribePage } from "~/features/blocks/components/UnsubscribePage";
import { getUnsubscribe } from "~/features/blocks/functions";
// oxlint-disable-next-line no-restricted-imports -- Only the POST handler uses it, and that never reaches the browser.
import { handleUnsubscribe } from "~/features/blocks/server/one-click";

// The unsubscribe link of every mail. Opening it changes nothing, because mail scanners open all
// links. The button on the page and the one in Gmail POST here.
export const Route = createFileRoute("/u/$id")({
  loader: ({ params }) => getUnsubscribe({ data: params.id }),
  head: () => ({
    meta: [
      { title: "Unsubscribe" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  server: {
    handlers: {
      POST: ({ request, params }) => handleUnsubscribe(request, params.id),
    },
  },
  component: RouteComponent,
});

function RouteComponent() {
  return <UnsubscribePage view={Route.useLoaderData()} />;
}
