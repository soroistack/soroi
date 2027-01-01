import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useSite } from "~/features/publishing/components/use-site";
import { EndpointArticle } from "~/features/reference/components/EndpointArticle";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/$slug/$endpoint");

export function PublicEndpoint() {
  const { slug, endpoint } = route.useParams();
  const { outline } = useSite();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.public.endpoint.queryOptions({ slug, endpoint }),
  );
  return (
    <EndpointArticle
      base={{ kind: "public", slug }}
      outline={outline}
      endpoint={data}
    />
  );
}
