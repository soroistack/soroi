import { useState } from "react";
import { cn } from "@soroi/ui";
import { EmailSummary } from "~/features/emails/components/EmailSummary";
import { EventItem } from "~/features/emails/components/EventItem";
import { demoTime, logMails } from "~/features/landing/demo-mails";

// A few e-mails of the log. The reader opens one and sees its steps.
export function LogDemo() {
  const [selected, setSelected] = useState(logMails[0]!);
  return (
    <div className="flex flex-col gap-3">
      <ul className="-mx-3 flex flex-col">
        {logMails.map((mail) => (
          <li key={mail.id}>
            <button
              type="button"
              aria-pressed={mail === selected}
              onClick={() => setSelected(mail)}
              className={cn(
                "rounded-control w-full cursor-pointer px-3 py-2.5 text-left transition-colors duration-150",
                mail === selected ? "bg-raised" : "hover:bg-raised/60",
              )}
            >
              <EmailSummary item={mail} time={demoTime(mail.createdAt)} />
            </button>
          </li>
        ))}
      </ul>
      <ol
        key={selected.id}
        aria-live="polite"
        className="send-step bg-raised/60 rounded-panel flex min-h-78 flex-col gap-4 p-5 sm:min-h-64"
      >
        {selected.steps.map((step) => (
          <EventItem key={step.title} {...step} time={demoTime(step.at)} />
        ))}
      </ol>
    </div>
  );
}
