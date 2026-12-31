import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useSite } from "~/features/publishing/components/use-site";
import { GuideArticle } from "~/features/reference/components/GuideArticle";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/$slug/guides/$flowId");

export function PublicGuide() {
  const { slug, flowId } = route.useParams();
  const { outline } = useSite();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.public.flow.queryOptions({ slug, flowId }),
  );
  return (
    <GuideArticle
      base={{ kind: "public", slug }}
      outline={outline}
      flow={data.flow}
      endpoints={data.endpoints}
    />
  );
}
