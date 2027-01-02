import type { Framework } from "~/features/own-site/frameworks";
import { frameworks } from "~/features/own-site/frameworks";
import { CodeBlock } from "~/ui/CodeBlock";
import { PickButton } from "~/ui/PickButton";

export function FrameworkSetup({
  framework,
  onPick,
}: {
  framework: Framework;
  onPick: (framework: Framework) => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-1">
        {frameworks.map((item) => (
          <PickButton
            key={item.name}
            picked={item === framework}
            onPick={() => onPick(item)}
          >
            {item.name}
          </PickButton>
        ))}
      </div>
      <div className="flex flex-col gap-4">
        <CodeBlock title="Terminal" value={framework.install} />
        {framework.code ? (
          <CodeBlock title={framework.file} value={framework.code} />
        ) : null}
        <p className="text-fg-muted text-sm">{framework.opens}</p>
      </div>
    </div>
  );
}
