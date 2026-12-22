import { ChevronRight } from "lucide-react";

// What happens on a push, as a short chain of steps.
export function DeployFlow({ steps }: { steps: string[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
      {steps.map((step, index) => (
        <li key={step} className="flex items-center gap-1.5">
          {index > 0 ? (
            <ChevronRight className="text-fg-subtle size-3.5" aria-hidden />
          ) : null}
          <span className="bg-raised/60 text-fg rounded-chip px-2 py-0.5">
            {step}
          </span>
        </li>
      ))}
    </ol>
  );
}
