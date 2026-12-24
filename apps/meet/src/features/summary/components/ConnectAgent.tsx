import { meetingLink } from "~/features/meetings/links";
import { CopyText } from "~/features/summary/components/CopyText";
import { followPrompt } from "~/features/summary/prompts";
import { accountUrl } from "~/platform/account-links";

export function ConnectAgent({ code }: { code: string }) {
  return (
    <section className="flex flex-col gap-3">
      <p className="text-fg-muted text-caption">
        No AI is here yet. Give this to an agent that is{" "}
        <a
          href={accountUrl("/agents")}
          target="_blank"
          rel="noreferrer"
          className="text-accent underline-offset-2 hover:underline"
        >
          connected to Soroi
        </a>
        .
      </p>
      <CopyText label="Copy prompt" text={followPrompt(meetingLink(code))} />
    </section>
  );
}
