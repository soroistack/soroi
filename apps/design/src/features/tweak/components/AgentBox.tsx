import { useState } from "react";
import { Bot, ClipboardCopy } from "lucide-react";
import { changeOptionPrompt, portablePrompt } from "~/features/prompts/prompts";
import { copyText } from "~/features/sharing/clipboard";
import { accountUrl } from "~/platform/account-links";
import { Button } from "~/ui/Button";
import { Textarea } from "~/ui/Textarea";

// Bigger changes go to the person's own agent. Design only writes the prompt.
export function AgentBox({
  prototype,
  option,
  editable,
  element,
  currentHtml,
}: {
  prototype: { id: string; title: string; brief: string };
  option: { id: string; name: string };
  editable: boolean;
  element: string | null;
  currentHtml: () => string;
}) {
  const [request, setRequest] = useState("");

  return (
    <section className="bg-raised/50 flex flex-col gap-2.5 p-4">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <Bot className="text-accent size-4" />
        Ask your agent
      </h3>
      <Textarea
        aria-label="What should change"
        placeholder={
          element
            ? `What should change in ${element.split(" ")[0]}?`
            : "Make the headline shorter, try a darker background..."
        }
        value={request}
        onChange={(event) => setRequest(event.target.value)}
        className="text-caption min-h-16"
      />
      {element ? (
        <p className="text-fg-subtle text-2xs truncate">
          The prompt names the selected element: {element}
        </p>
      ) : null}
      {editable ? (
        <Button
          size="sm"
          variant="primary"
          onClick={() =>
            copyText(
              changeOptionPrompt({ prototype, option, request, element }),
              "Prompt copied. Paste it into Claude Code or your agent.",
            )
          }
        >
          <ClipboardCopy />
          Copy prompt for Soroi agent
        </Button>
      ) : null}
      <Button
        size="sm"
        variant="ghost"
        onClick={() =>
          copyText(
            portablePrompt({
              title: prototype.title,
              brief: prototype.brief,
              optionName: option.name,
              html: currentHtml(),
            }).replace("What to change: ", `What to change: ${request.trim()}`),
            "Prompt with the HTML copied. Paste it into any AI chat.",
          )
        }
      >
        Copy with HTML for any AI
      </Button>
      {editable ? (
        <a
          href={accountUrl("/agents")}
          className="text-fg-subtle hover:text-fg text-2xs underline-offset-2 hover:underline"
        >
          Agent not connected yet? Set it up in Soroi Account.
        </a>
      ) : null}
    </section>
  );
}
