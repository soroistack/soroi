import { accountUrl } from "~/platform/account-links";
import { CodeBlock } from "~/ui/CodeBlock";

const PROMPT =
  "Read the routes of this project, with their validation and answers, and add the API to Soroi APIs. Write the flows people go through too. Save group by group.";

export function ConnectAgent() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Let your agent write it</h2>
        <p className="text-fg-muted max-w-prose">
          Open your coding agent in the project folder and paste this. It reads
          the code and saves the API here. Ask it again when the routes change.
        </p>
      </div>
      <CodeBlock title="For your agent" value={PROMPT} />
      <p className="text-fg-muted max-w-prose text-sm">
        The agent needs the Soroi MCP. Add it once with this command. You decide
        what it may change in{" "}
        <a
          href={accountUrl("/agents")}
          className="text-accent font-medium underline-offset-4 hover:underline"
        >
          Account
        </a>
        .
      </p>
      <CodeBlock
        title="For Claude Code"
        value={`claude mcp add --transport http --scope user soroi ${accountUrl("/mcp")}`}
      />
    </section>
  );
}
