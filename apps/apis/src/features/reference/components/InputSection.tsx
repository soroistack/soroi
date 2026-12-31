import type { BodyField, Param } from "~/features/api-doc/api-doc";
import { InputRow } from "~/features/reference/components/InputRow";

export function InputSection({
  title,
  note,
  inputs,
}: {
  title: string;
  note?: string;
  inputs: (Param | BodyField)[];
}) {
  return (
    <section className="flex flex-col gap-1">
      <h2 className="flex flex-wrap items-baseline gap-x-3 text-base font-semibold">
        {title}
        {note ? (
          <span className="text-fg-subtle text-caption font-normal">
            {note}
          </span>
        ) : null}
      </h2>
      <ul>
        {inputs.map((input) => (
          <InputRow key={input.name} input={input} />
        ))}
      </ul>
    </section>
  );
}
