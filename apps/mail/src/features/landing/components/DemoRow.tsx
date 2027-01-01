import type { DemoMail } from "~/features/landing/demo-mail";
import { cn } from "@soroi/ui";
import { addressMark } from "~/features/landing/demo-mail";

export function DemoRow({
  mail,
  active,
  link,
}: {
  mail: DemoMail;
  active: boolean;
  link?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-control flex items-start gap-3 px-3 py-2.5 transition-colors duration-150 sm:items-center",
        mail.unread && "bg-surface",
        active && "bg-accent/20",
      )}
    >
      <span
        className={cn(
          "mt-2 size-2.5 shrink-0 rounded-full sm:mt-0",
          mail.unread && "bg-accent",
        )}
      />
      <span className="mail-row min-w-0 flex-1">
        <span
          className={cn(
            "truncate",
            mail.unread ? "font-semibold" : "text-fg-muted",
          )}
        >
          {mail.from}
        </span>
        <span className="text-fg-subtle truncate">
          <span
            className={cn(
              "mr-3",
              mail.unread ? "text-fg font-semibold" : "text-fg-muted",
            )}
          >
            {mail.subject}
          </span>
          {mail.preview}
        </span>
        <span className="text-fg-subtle text-caption">
          {addressMark(mail.box)}
        </span>
        <span
          data-link={link}
          className={cn(
            "text-2xs justify-self-end font-mono",
            mail.unread ? "text-accent font-semibold" : "text-fg-subtle",
          )}
        >
          {mail.at}
        </span>
      </span>
    </div>
  );
}
