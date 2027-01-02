import type { BodyField, Param } from "~/features/api-doc/api-doc";
import { AboutText } from "~/features/reference/components/AboutText";

// One parameter or body field. "items[].count" shows where the field sits, with the last name strong.
export function InputRow({
  input,
  answered = false,
}: {
  input: Param | BodyField;
  answered?: boolean;
}) {
  const cut = "in" in input ? 0 : input.name.lastIndexOf(".") + 1;
  const { example } = input;
  const presence = answered
    ? input.required
      ? null
      : "not always there"
    : input.required
      ? "required"
      : "optional";
  return (
    <li className="flex flex-col gap-1 py-3">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <code className="font-mono text-sm wrap-anywhere">
          <span className="text-fg-subtle">{input.name.slice(0, cut)}</span>
          <span className="font-semibold">{input.name.slice(cut)}</span>
        </code>
        {input.type ? (
          <span className="text-fg-muted text-caption">{input.type}</span>
        ) : null}
        {presence ? (
          <span className="text-fg-subtle text-caption">{presence}</span>
        ) : null}
      </p>
      {input.about ? (
        <p className="text-fg-muted text-sm whitespace-pre-line">
          <AboutText text={input.about} />
        </p>
      ) : null}
      {input.options?.length ? (
        <p className="text-fg-muted text-caption">
          One of{" "}
          <code className="text-fg font-mono text-xs wrap-anywhere">
            {input.options.map(String).join(", ")}
          </code>
        </p>
      ) : null}
      {example !== undefined ? (
        <p className="text-fg-muted text-caption">
          For example{" "}
          <code className="text-fg font-mono text-xs wrap-anywhere">
            {typeof example === "string" ? example : JSON.stringify(example)}
          </code>
        </p>
      ) : null}
    </li>
  );
}
