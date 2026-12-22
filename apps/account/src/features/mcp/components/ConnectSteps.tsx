import type { ConnectStep } from "~/features/mcp/agents";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";
import { CodeBlock } from "~/ui/CodeBlock";

export function ConnectSteps({ steps }: { steps: ConnectStep[] }) {
  return (
    <ol className="flex flex-col gap-4">
      {steps.map((step) => (
        <li key={step.text} className="flex min-w-0 flex-col gap-2 text-sm">
          {step.href ? (
            <a
              href={step.href}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ size: "sm" }), "w-fit")}
            >
              {step.text}
            </a>
          ) : (
            <p className="max-w-xl">{step.text}</p>
          )}
          {step.code ? (
            <CodeBlock
              code={step.code.value}
              label={step.code.label}
              file={step.code.file}
            />
          ) : null}
        </li>
      ))}
    </ol>
  );
}
