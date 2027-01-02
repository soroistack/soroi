import type { ResponseInfo } from "~/features/api-doc/api-doc";
import { AboutText } from "~/features/reference/components/AboutText";
import { InputRow } from "~/features/reference/components/InputRow";
import { StatusLine } from "~/features/reference/components/StatusLine";

export function AnswerItem({
  answer,
  sameAs,
}: {
  answer: ResponseInfo;
  sameAs?: number;
}) {
  return (
    <li className="flex flex-col gap-1 py-3">
      <StatusLine status={answer.status} />
      {answer.about ? (
        <p className="text-fg-muted text-sm whitespace-pre-line">
          <AboutText text={answer.about} />
        </p>
      ) : null}
      {sameAs ? (
        <p className="text-fg-muted text-sm">The same fields as in {sameAs}.</p>
      ) : answer.fields?.length ? (
        <ul>
          {answer.fields.map((field) => (
            <InputRow key={field.name} input={field} answered />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
