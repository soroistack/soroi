import type { CardFix } from "~/features/patching/patching";
import { useT } from "~/features/i18n/use-t";
import { FixRowItem } from "~/features/patching/components/FixRowItem";
import { cn } from "~/ui/class-names";

const MODE_TONE: Record<CardFix["mode"], string> = {
  ready: "text-plasma",
  app: "text-flare",
  automatic: "text-ion",
  none: "text-fg-muted",
};

// What this patch means for the workspace's own servers and apps.
export function CardFixSection({ fix }: { fix: CardFix }) {
  const t = useT();
  return (
    <section aria-labelledby="card-fix-heading" className="flex flex-col gap-1">
      <h3 id="card-fix-heading" className="text-fg text-sm font-medium">
        {t("patching.cardFixSection.onYourServers")}
      </h3>
      <p className={cn("text-sm", MODE_TONE[fix.mode])}>{fix.summary}</p>
      {fix.rows.length ? (
        <ul>
          {fix.rows.map((row, index) => (
            <FixRowItem key={index} row={row} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
