import type { Outline } from "~/features/api-doc/outline";
import type {
  EndpointView,
  FlowView,
  ReferenceBase,
} from "~/features/reference/reference-base";
import { endpointKey } from "~/features/api-doc/keys";
import { AboutText } from "~/features/reference/components/AboutText";
import { GuideStep } from "~/features/reference/components/GuideStep";

export function GuideArticle({
  base,
  outline,
  flow,
  endpoints,
}: {
  base: ReferenceBase;
  outline: Outline;
  flow: FlowView;
  endpoints: { slug: string; endpoint: EndpointView }[];
}) {
  return (
    <article className="flex flex-col gap-10">
      <header className="flex flex-col gap-3">
        <h1 className="font-display text-title font-medium tracking-tight">
          {flow.name}
        </h1>
        {flow.about ? (
          <p className="text-fg-muted max-w-prose whitespace-pre-line">
            <AboutText text={flow.about} />
          </p>
        ) : null}
      </header>
      <ol className="flex flex-col gap-14">
        {(flow.steps ?? []).map((step, index) => (
          <GuideStep
            key={index}
            base={base}
            outline={outline}
            step={step}
            found={endpoints.find(
              (item) => endpointKey(item.endpoint) === step.call,
            )}
          />
        ))}
      </ol>
    </article>
  );
}
