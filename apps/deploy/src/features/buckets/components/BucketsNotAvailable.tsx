import { Archive } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

export function BucketsNotAvailable() {
  const t = useT();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("buckets.bucketsNotAvailable.buckets")} />
      <GlassPanel>
        <EmptyState
          icon={Archive}
          title={t("buckets.bucketsNotAvailable.notAvailableOnThis")}
          description={t("buckets.bucketsNotAvailable.bucketsAreOnlyFor")}
        />
      </GlassPanel>
    </div>
  );
}
