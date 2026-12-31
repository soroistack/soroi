import type { Outline } from "~/features/api-doc/outline";
import type {
  EndpointView,
  ReferenceBase,
} from "~/features/reference/reference-base";
import { endpointKey } from "~/features/api-doc/api-doc";
import { AnswerExample } from "~/features/reference/components/AnswerExample";
import { CallLine } from "~/features/reference/components/CallLine";
import { CaseItem } from "~/features/reference/components/CaseItem";
import { InputSection } from "~/features/reference/components/InputSection";
import { NextEndpoint } from "~/features/reference/components/NextEndpoint";
import { RequestCode } from "~/features/reference/components/RequestCode";
import { StatusLine } from "~/features/reference/components/StatusLine";

const PARAM_TITLES = [
  ["path", "In the path"],
  ["query", "In the query"],
  ["header", "Headers"],
] as const;

const BODY_NOTES = {
  json: "JSON",
  form: "form",
  multipart: "form with files",
  text: "plain text",
};

export function EndpointArticle({
  base,
  outline,
  endpoint,
}: {
  base: ReferenceBase;
  outline: Outline;
  endpoint: EndpointView;
}) {
  const key = endpointKey(endpoint);
  const params = endpoint.params ?? [];
  const responses = endpoint.responses ?? [];
  const signIn = endpoint.auth ? Object.keys(outline.headers) : [];
  return (
    <article className="grid gap-x-12 gap-y-8 xl:grid-cols-2 xl:grid-rows-[auto_1fr]">
      <header className="flex min-w-0 flex-col gap-3">
        <h1 className="font-display text-title font-medium tracking-tight wrap-anywhere">
          {endpoint.name ?? key}
        </h1>
        <CallLine method={endpoint.method} path={endpoint.path} />
        {endpoint.about ? (
          <p className="text-fg-muted max-w-prose whitespace-pre-line">
            {endpoint.about}
          </p>
        ) : null}
        {endpoint.auth ? (
          <p className="text-fg-muted text-sm">
            Needs sign-in
            {signIn.length > 0 ? (
              <>
                {" with "}
                <code className="text-fg font-mono text-xs">
                  {signIn.join(", ")}
                </code>
              </>
            ) : null}
            .
          </p>
        ) : null}
        {endpoint.source ? (
          <p className="text-fg-muted text-sm">
            In the code at{" "}
            <code className="text-fg font-mono text-xs wrap-anywhere">
              {endpoint.source}
            </code>
          </p>
        ) : null}
      </header>
      <div className="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1">
        <div className="flex flex-col gap-4 xl:sticky xl:top-24">
          <RequestCode key={key} endpoint={endpoint} outline={outline} />
          <AnswerExample key={`${key} answer`} responses={responses} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-8">
        {PARAM_TITLES.map(([place, title]) => {
          const inputs = params.filter((param) => param.in === place);
          return inputs.length > 0 ? (
            <InputSection key={place} title={title} inputs={inputs} />
          ) : null;
        })}
        {endpoint.body?.fields?.length ? (
          <InputSection
            title="Body"
            note={BODY_NOTES[endpoint.body.type ?? "json"]}
            inputs={endpoint.body.fields}
          />
        ) : null}
        {responses.length > 0 ? (
          <section className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">Answers</h2>
            <ul>
              {responses.map((item, index) => (
                <li key={index} className="flex flex-col gap-1 py-3">
                  <StatusLine status={item.status} />
                  {item.about ? (
                    <p className="text-fg-muted text-sm whitespace-pre-line">
                      {item.about}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {endpoint.cases?.length ? (
          <section className="flex flex-col gap-1">
            <h2 className="flex flex-wrap items-baseline gap-x-3 text-base font-semibold">
              Cases
              <span className="text-fg-subtle text-caption font-normal">
                only for your team
              </span>
            </h2>
            <ul>
              {endpoint.cases.map((item, index) => (
                <CaseItem key={index} item={item} />
              ))}
            </ul>
          </section>
        ) : null}
        <NextEndpoint base={base} outline={outline} current={key} />
      </div>
    </article>
  );
}
