import { useState } from "react";
import { Button, buttonVariants } from "@soroi/ui";
import { Check, Copy } from "lucide-react";
import { SettingsSection } from "~/features/mailbox/components/SettingsSection";
import { softButton } from "~/features/shell/look";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useKeys } from "~/features/shortcuts/use-keys";
import { accountUrl } from "~/platform/account-links";

const PROMPT =
  "Go through my unread mail in Soroi Mail. Archive newsletters and receipts, label what I must answer as Answer, and write a draft for each of those. Then tell me in a short list what is left.";

export function AgentSection() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(PROMPT);
    setCopied(true);
  };
  useKeys({ copyPrompt: () => void copy() });
  return (
    <SettingsSection
      title="Your agent"
      text="Your own agent can search your mail, sort it and write drafts. It cannot send: you press Send. Mail is off for agents until you turn it on."
    >
      <p className="bg-raised/60 rounded-control px-4 py-3 text-sm">{PROMPT}</p>
      <div className="flex flex-wrap gap-2">
        <Button className={softButton} onClick={() => void copy()}>
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy prompt"}
          <KeyHint id="copyPrompt" />
        </Button>
        <a
          href={accountUrl("/agents")}
          className={buttonVariants({ variant: "ghost" })}
        >
          Agent access
        </a>
      </div>
    </SettingsSection>
  );
}
