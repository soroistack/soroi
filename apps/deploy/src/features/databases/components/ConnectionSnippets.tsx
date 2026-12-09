import type { ConnectionParts } from "~/features/databases/connection-snippets";
import { connectionSnippets } from "~/features/databases/connection-snippets";
import { useT } from "~/features/i18n/use-t";
import { CopyButton } from "~/ui/CopyButton";
import { Tabs } from "~/ui/Tabs";

export function ConnectionSnippets({ parts }: { parts: ConnectionParts }) {
  const t = useT();
  const snippets = connectionSnippets(parts);

  return (
    <Tabs
      className="gap-3"
      tabs={snippets.map((snippet) => ({
        value: snippet.key,
        label: snippet.label,
        content: (
          <div className="border-line bg-raised/40 rounded-control relative border">
            <pre className="text-fg px-3 py-2.5 pr-11 font-mono text-[0.8125rem] leading-relaxed break-all whitespace-pre-wrap">
              {snippet.code}
            </pre>
            <CopyButton
              value={snippet.code}
              label={t("databases.connectionSnippets.label", {
                name: snippet.label,
              })}
              className="absolute top-2 right-2"
            />
          </div>
        ),
      }))}
    />
  );
}
