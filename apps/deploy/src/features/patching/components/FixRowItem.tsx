import type { FixRow } from "~/features/patching/patching";
import { useMessage } from "~/features/i18n/message-catalog";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { FIX_STATE_VIEW } from "~/features/patching/components/fix-state-view";
import { PatchApplyButton } from "~/features/patching/components/PatchApplyButton";
import { cn } from "~/ui/class-names";

export function FixRowItem({ row }: { row: FixRow }) {
  const message = useMessage();
  const format = useFormat();
  const t = useT();
  const view = FIX_STATE_VIEW[row.state];
  return (
    <li className="border-line flex items-start gap-3 border-b py-3 last:border-b-0">
      <span
        aria-hidden
        className={cn("mt-1.5 size-2 shrink-0 rounded-full", view.dot)}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="text-fg font-medium">{row.subject.label}</span>
          <span className={view.text}>{t(view.labelKey)}</span>
          {row.at ? (
            <span className="text-fg-subtle font-mono text-xs tabular-nums">
              {format.moment(row.at)}
            </span>
          ) : null}
        </span>
        <span className="text-fg-muted text-sm leading-relaxed">
          {message(row.text)}
        </span>
      </span>
      {row.action ? <PatchApplyButton action={row.action} /> : null}
    </li>
  );
}
