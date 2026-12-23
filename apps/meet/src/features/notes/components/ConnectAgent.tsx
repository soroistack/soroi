import { useQuery } from "@tanstack/react-query";
import { meetingLink } from "~/features/meetings/links";
import { CopyText } from "~/features/notes/components/CopyText";
import {
  followPrompt,
  GUEST_PROMPT,
  guestCommand,
} from "~/features/notes/prompts";
import { accountUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";

// How a person's own AI gets into the call. Members use Soroi MCP, everyone else a link for this call.
export function ConnectAgent({
  ticket,
  code,
  member,
}: {
  ticket: string;
  code: string;
  member: boolean;
}) {
  const trpc = useTRPC();
  const link = useQuery(
    trpc.notes.agentLink.queryOptions(
      { ticket },
      { enabled: !member, staleTime: Infinity },
    ),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h3 className="font-medium">Your AI</h3>
        <p className="text-fg-muted text-caption">
          {member ? (
            <>
              Give this to an agent that is{" "}
              <a
                href={accountUrl("/agents")}
                target="_blank"
                rel="noreferrer"
                className="text-accent underline-offset-2 hover:underline"
              >
                connected to Soroi
              </a>
              . It follows the call, draws the whiteboard and sums the meeting
              up for you.
            </>
          ) : (
            "Connect an agent to this call, then give it the prompt. The address works only for this call, while you are in it. Keep it to yourself."
          )}
        </p>
      </div>
      {member ? (
        <CopyText label="Copy prompt" text={followPrompt(meetingLink(code))} />
      ) : link.data ? (
        <>
          <CopyText
            label="Copy command for Claude Code"
            text={guestCommand(link.data.url)}
          />
          <CopyText label="Copy prompt" text={GUEST_PROMPT} />
        </>
      ) : null}
    </section>
  );
}
