import { cn } from "@soroi/ui";
import { useMembers } from "~/features/members/components/use-members";
import { parseMessage } from "~/features/messages/message-text";
import { useSession } from "~/features/session/components/use-session";

export function MessageBody({ body }: { body: string }) {
  const { nameOf } = useMembers();
  const session = useSession();
  return (
    <div className="text-sm leading-6 break-words whitespace-pre-wrap">
      {parseMessage(body).map((part, index) => {
        if (part.kind === "text") return part.text;
        if (part.kind === "mention")
          return (
            <span
              key={index}
              className={cn(
                "rounded-chip px-0.5 font-medium",
                part.userId === session.user.id
                  ? "bg-accent/20 text-fg"
                  : "bg-accent/10 text-accent",
              )}
            >
              @{nameOf(part.userId)}
            </span>
          );
        if (part.kind === "link")
          return (
            <a
              key={index}
              href={part.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline decoration-current/30 underline-offset-2 hover:decoration-current"
            >
              {part.text}
            </a>
          );
        if (part.kind === "code")
          return (
            <code
              key={index}
              className="bg-raised rounded-chip text-caption px-1 py-0.5 font-mono"
            >
              {part.text}
            </code>
          );
        return (
          <pre
            key={index}
            className="bg-raised rounded-control text-caption my-1 overflow-x-auto px-3 py-2 font-mono whitespace-pre"
          >
            {part.text}
          </pre>
        );
      })}
    </div>
  );
}
