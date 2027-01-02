import type { Outline } from "~/features/api-doc/outline";
import type {
  EndpointView,
  FlowView,
  ReferenceBase,
} from "~/features/reference/reference-base";
import { AnswerExample } from "~/features/reference/components/AnswerExample";
import { CallLine } from "~/features/reference/components/CallLine";
import { ReferenceLink } from "~/features/reference/components/ReferenceLink";
import { RequestCode } from "~/features/reference/components/RequestCode";
import { variableName } from "~/features/reference/curl";

type Step = NonNullable<FlowView["steps"]>[number];

export function GuideStep({
  base,
  outline,
  step,
  found,
}: {
  base: ReferenceBase;
  outline: Outline;
  step: Step;
  found?: { slug: string; endpoint: EndpointView };
}) {
  const endpoint = found?.endpoint;
  const [method = "", path = ""] = step.call.split(" ");
  const answers = endpoint?.responses ?? [];
  const answer = step.expect
    ? answers.filter((item) => item.status === step.expect)
    : answers.filter((item) => item.status < 300).slice(0, 1);
  const kept = Object.entries(step.save ?? {});
  return (
    <li className="grid gap-x-12 gap-y-4 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col items-start gap-2 xl:sticky xl:top-20 xl:self-start">
        <h2 className="text-lg leading-7 font-semibold text-balance">
          {step.note ?? endpoint?.name ?? step.call}
        </h2>
        {found ? (
          <ReferenceLink
            base={base}
            to={{ page: "endpoint", slug: found.slug }}
            className="hover:text-accent max-w-full py-1 transition-colors duration-150"
          >
            <CallLine method={method} path={path} />
          </ReferenceLink>
        ) : (
          <CallLine method={method} path={path} />
        )}
        {step.note && endpoint?.about ? (
          <p className="text-fg-muted max-w-prose text-sm whitespace-pre-line">
            {endpoint.about}
          </p>
        ) : null}
        {kept.map(([name, from]) => (
          <p key={name} className="text-fg-muted text-sm">
            Keep <code className="text-fg font-mono text-xs">{from}</code> from
            the answer as{" "}
            <code className="text-fg font-mono text-xs">
              {`${variableName(name)}`}
            </code>
            .
          </p>
        ))}
        {step.inside?.length ? (
          <div className="mt-2 flex flex-col gap-1">
            <h3 className="text-caption text-fg-subtle font-medium">
              Inside, only for your team
            </h3>
            <ul className="flex flex-col gap-1">
              {step.inside.map((item, index) => (
                <li key={index} className="text-fg-muted text-sm">
                  <span className="text-fg font-medium">{item.to}</span>{" "}
                  {item.does}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {endpoint ? (
        <div className="flex min-w-0 flex-col gap-3">
          <RequestCode
            endpoint={endpoint}
            outline={outline}
            call={{ params: step.params, body: step.body, auth: step.auth }}
          />
          <AnswerExample responses={answer} />
        </div>
      ) : null}
    </li>
  );
}
