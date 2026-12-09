import type { CardFix } from "~/features/patching/patching";
import { FIX_STATE_VIEW } from "~/features/patching/components/fix-state-view";
import { formatPatchTime } from "~/features/patching/patching";
import { cn } from "~/ui/class-names";
import { useT } from "~/features/i18n/use-t";

// The card's fix status in one line: the row that matters most, e.g. "Patch ready on apps-1".
export function CardFixLine({ fix }: { fix: CardFix }) {
  const t = useT();
  const top = fix.rows[0];
  const state = top?.state ?? (fix.mode === "app" ? "app" : "not_affected");
  const view = FIX_STATE_VIEW[state];
  const others = fix.rows.length - 1;
  const where = top?.subject.type === "app" ? ":" : " on";
  const text = top
    ? `${view.label}${where} ${top.subject.label}${top.at ? `, ${formatPatchTime(top.at)}` : ""}${others > 0 ? ` and ${others} more` : ""}`
    : fix.mode === "app"
      ? t("patching.cardFixLine.fixInYourApp")
      : t("patching.cardFixLine.notOnYourServers");

  return (
    <span className="flex items-center gap-2 text-sm">
      <span
        aria-hidden
        className={cn("size-2 shrink-0 rounded-full", view.dot)}
      />
      <span className={cn("font-medium", view.text)}>{text}</span>
    </span>
  );
}
