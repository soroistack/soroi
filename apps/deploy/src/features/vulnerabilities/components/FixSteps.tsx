import type { FixTab } from "~/features/vulnerabilities/vulnerabilities";
import { useT } from "~/features/i18n/use-t";
import { CopyButton } from "~/ui/CopyButton";
import { Tabs } from "~/ui/Tabs";

// Steps mark inline code with backticks, like Markdown.
function prose(text: string) {
  return text.split(/(`[^`]+`)/).map((part, index) =>
    part.startsWith("`") ? (
      <code
        key={index}
        className="bg-raised rounded-chip px-1 font-mono text-[0.8125rem]"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

export function FixSteps({ tabs }: { tabs: FixTab[] }) {
  const t = useT();
  return (
    <Tabs
      tabs={tabs.map((fix) => ({
        value: fix.tab,
        label: fix.tab,
        content: (
          <ol className="text-fg-muted flex list-decimal flex-col gap-2.5 pl-5 text-sm leading-relaxed">
            {fix.steps.map((step, index) =>
              typeof step === "string" ? (
                <li key={index}>{prose(step)}</li>
              ) : (
                <li key={index}>
                  <div className="border-line bg-canvas rounded-control flex items-center gap-2 border py-1.5 pr-1.5 pl-3">
                    <code className="text-fg min-w-0 flex-1 overflow-x-auto font-mono text-[0.8125rem] whitespace-pre">
                      {step.cmd}
                    </code>
                    <CopyButton
                      value={step.cmd}
                      label={t("vulnerabilities.copy.command")}
                    />
                  </div>
                </li>
              ),
            )}
          </ol>
        ),
      }))}
    />
  );
}
