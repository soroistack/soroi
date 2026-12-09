import { Archive } from "lucide-react";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

export function BucketsNotAvailable() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Buckets" />
      <GlassPanel>
        <EmptyState
          icon={Archive}
          title="Not available on this Soroi Deploy"
          description="Buckets are only for the owner of this Soroi Deploy."
        />
      </GlassPanel>
    </div>
  );
}
