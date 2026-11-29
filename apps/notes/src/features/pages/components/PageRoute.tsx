import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { PageScreen } from "~/features/pages/components/PageScreen";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$pageId");

// The key remounts the editor and the autosave queue when you open another page.
export function PageRoute() {
  const { pageId } = route.useParams();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.pages.get.queryOptions({ pageId }));
  return <PageScreen key={pageId} data={data} />;
}
