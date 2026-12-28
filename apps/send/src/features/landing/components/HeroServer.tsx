import { cn } from "@soroi/ui";
import { Server } from "lucide-react";
import { bounced } from "~/features/landing/demo-mails";

// The mail server of a shop that has closed. It does not know the address any more.
export function HeroServer({ refused }: { refused: boolean }) {
  return (
    <div
      data-to="shop"
      className="rounded-panel bg-surface shadow-menu overflow-hidden"
    >
      <p className="text-fg-muted flex h-14 items-center gap-3 px-5 text-sm">
        <Server className="size-4 shrink-0" />
        <span className="truncate">Mail server of vana-pood.ee</span>
      </p>
      <div className="px-5 pb-5 font-mono text-xs leading-6">
        <p>220 vana-pood.ee ready</p>
        <div
          className={cn(
            "transition-opacity duration-300",
            !refused && "opacity-0",
          )}
        >
          <p className="text-fg-muted truncate">RCPT TO: {bounced.to[0]}</p>
          <p className="text-del font-semibold">550 5.1.1 user unknown</p>
        </div>
      </div>
    </div>
  );
}
