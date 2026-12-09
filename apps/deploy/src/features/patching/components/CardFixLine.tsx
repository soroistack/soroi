import type { CardFix } from "~/features/patching/patching";
import { FIX_STATE_VIEW } from "~/features/patching/components/fix-state-view";
import { cn } from "~/ui/class-names";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";

// The card's fix status in one line: the row that matters most, e.g. "Patch ready on apps-1".
export function CardFixLine({ fix }: { fix: CardFix }) {
  const format = useFormat();
  const t = useT();
  const top = fix.rows[0];
  const state = top?.state ?? (fix.mode === "app" ? "app" : "not_affected");
  const view = FIX_STATE_VIEW[state];
  const others = fix.rows.length - 1;
  const text = top
    ? t(
        top.subject.type === "app"
          ? "patching.cardFixLine.lineApp"
          : "patching.cardFixLine.lineServer",
        {
          state: t(view.labelKey),
          subject: top.subject.label,
          at: top.at ? format.moment(top.at) : "none",
          others: Math.max(0, others),
        },
      )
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
