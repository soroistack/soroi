import type { HomeItem } from "~/features/landing/demo-home";
import { cn } from "@soroi/ui";
import { Copy } from "lucide-react";
import { KindIcon } from "~/features/items/components/KindIcon";
import { OtpCode } from "~/features/otp/components/OtpCode";

export function HeroItem({
  item,
  open,
  pressed,
  copied,
}: {
  item: HomeItem;
  open: boolean;
  pressed: boolean;
  copied: boolean;
}) {
  return (
    <li className="relative grid items-center py-2.5">
      <span data-sheet={item.id} className="secrets-end" />
      <span
        data-gone={open || undefined}
        aria-hidden={open}
        className="secrets-sealed text-fg-subtle truncate font-mono text-xs"
      >
        {item.box}
      </span>
      <div
        data-here={open || undefined}
        className="secrets-open flex min-w-0 items-center gap-2 sm:gap-3"
      >
        <KindIcon kind={item.data.kind} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{item.data.name}</span>
          <span className="text-fg-muted text-caption truncate">
            {item.data.username || "Note"}
          </span>
        </div>
        {item.otp ? <OtpCode value={item.otp} /> : null}
        <span
          className={cn(
            "rounded-chip text-fg-subtle grid size-8 shrink-0 place-items-center transition duration-150",
            pressed && "bg-raised text-fg scale-90",
            copied && "bg-raised text-accent",
          )}
        >
          <Copy className="size-4" />
        </span>
      </div>
    </li>
  );
}
