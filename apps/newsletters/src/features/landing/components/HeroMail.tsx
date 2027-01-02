import type { DemoAsk } from "~/features/landing/hero-script";
import { Button } from "@soroi/ui";
import { DEMO_ADDRESS } from "~/features/landing/demo-mails";
import { demoAsks } from "~/features/landing/hero-script";
import { MailFrame } from "~/features/newsletters/components/MailFrame";

export function HeroMail({
  chosen,
  isPressed,
  onSend,
}: {
  chosen: DemoAsk;
  isPressed: boolean;
  onSend: () => void;
}) {
  return (
    <div
      data-sheet="hub"
      data-thread-mail
      className="bg-surface rounded-panel shadow-menu min-w-0"
    >
      <div
        data-thread-head
        className="flex items-center justify-between gap-4 px-5 py-4"
      >
        <p aria-live="polite" className="min-w-0 truncate text-lg font-medium">
          {chosen.subject}
        </p>
        <span data-pressed={isPressed || undefined} className="news-press">
          <Button variant="primary" onClick={onSend}>
            Send
          </Button>
        </span>
      </div>
      <div className="news-mail">
        {demoAsks.map(({ id, html }) => (
          <div key={id} inert data-shown={id === chosen.id || undefined}>
            <MailFrame html={html} postalAddress={DEMO_ADDRESS} />
          </div>
        ))}
      </div>
    </div>
  );
}
