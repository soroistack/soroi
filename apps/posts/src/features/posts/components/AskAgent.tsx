import { agentPrompts } from "~/features/posts/agent-prompts";
import { accountUrl } from "~/platform/account-links";
import { CodeBlock } from "~/ui/CodeBlock";

// Soroi Posts has no AI buttons. This shows what to tell your own agent; the result shows up here.
export function AskAgent({
  post,
  picked,
  hasDesigns,
}: {
  post: { id: string; title: string };
  picked: { name: string } | null;
  hasDesigns: boolean;
}) {
  const prompts = agentPrompts(post, picked, hasDesigns);
  return (
    <section className="rounded-panel border-line bg-surface flex flex-col gap-3 border p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">Ask your AI</h2>
        <p className="text-fg-muted text-caption">
          Copy a prompt into Claude Code or another agent connected under{" "}
          <a
            href={accountUrl("/agents")}
            className="text-fg underline underline-offset-2"
          >
            AI agents
          </a>
          . Change the words as you like. New designs and copies show up here.
        </p>
      </div>
      {prompts.map((prompt) => (
        <div key={prompt.label} className="flex flex-col gap-1">
          <span className="text-fg-subtle text-2xs">{prompt.label}</span>
          <CodeBlock
            code={prompt.text}
            label={`Copy the ${prompt.label} prompt`}
            wrap
          />
        </div>
      ))}
    </section>
  );
}
