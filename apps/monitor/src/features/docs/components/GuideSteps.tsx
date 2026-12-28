import type { Guide } from "~/features/docs/guide-types";
import type { GuideValues } from "~/features/docs/guides";
import { fillPlaceholders } from "~/features/docs/guides";
import { CodeBlock } from "~/ui/CodeBlock";

export function GuideSteps({
  guide,
  values,
}: {
  guide: Guide;
  values: GuideValues;
}) {
  return (
    <ol className="flex flex-col gap-8">
      {guide.steps.map((step, index) => (
        <li
          key={step.title}
          className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3"
        >
          <span className="border-line-strong text-caption text-fg-muted grid size-7 place-items-center rounded-full border font-mono">
            {index + 1}
          </span>
          <div className="flex min-w-0 flex-col gap-2 pt-0.5">
            <h3 className="font-medium">{step.title}</h3>
            {step.text ? (
              <p className="text-fg-muted max-w-prose text-sm">{step.text}</p>
            ) : null}
            {step.code ? (
              <CodeBlock
                label={step.code.file ?? "code"}
                file={step.code.file}
                code={fillPlaceholders(step.code.code, values)}
              />
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
