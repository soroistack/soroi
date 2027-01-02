import type { Outline } from "~/features/api-doc/outline";
import type {
  PublicEndpoint,
  PublicFlow,
} from "~/features/publishing/public-doc";
import type {
  ReferenceBase,
  ReferenceTarget,
} from "~/features/reference/reference-base";
import { endpointKey } from "~/features/api-doc/keys";
import { EndpointArticle } from "~/features/reference/components/EndpointArticle";
import { GuideArticle } from "~/features/reference/components/GuideArticle";
import { Overview } from "~/features/reference/components/Overview";

export function SiteArticle({
  base,
  outline,
  target,
  endpoints,
  flows,
}: {
  base: ReferenceBase;
  outline: Outline;
  target: ReferenceTarget;
  endpoints: { slug: string; endpoint: PublicEndpoint }[];
  flows: PublicFlow[];
}) {
  if (target.page === "endpoint") {
    const found = endpoints.find((item) => item.slug === target.slug);
    if (found)
      return (
        <>
          <title>{`${found.endpoint.name ?? endpointKey(found.endpoint)} · ${outline.name}`}</title>
          <EndpointArticle
            base={base}
            outline={outline}
            endpoint={found.endpoint}
          />
        </>
      );
  }
  if (target.page === "guide") {
    const flow = flows.find((item) => item.id === target.id);
    if (flow)
      return (
        <>
          <title>{`${flow.name} · ${outline.name}`}</title>
          <GuideArticle
            base={base}
            outline={outline}
            flow={flow}
            endpoints={endpoints}
          />
        </>
      );
  }
  return (
    <>
      <title>{outline.name}</title>
      <Overview base={base} outline={outline} />
    </>
  );
}
