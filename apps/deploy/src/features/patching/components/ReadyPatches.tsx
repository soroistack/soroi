import { useSuspenseQuery } from "@tanstack/react-query";
import { FixRowItem } from "~/features/patching/components/FixRowItem";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";

// Patches that restart something. Each waits for the owner's confirm.
export function ReadyPatches() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.patching.overview.queryOptions());
  if (data.ready.length === 0) return null;
  return (
    <section
      aria-labelledby="ready-patches-heading"
      className="flex flex-col gap-3"
    >
      <h2
        id="ready-patches-heading"
        className="font-display text-fg text-lg font-medium tracking-tight"
      >
        Ready to apply
      </h2>
      <GlassPanel className="px-4">
        <ul>
          {data.ready.map((row) => (
            <FixRowItem
              key={`${row.subject.id}:${row.action?.type ?? ""}`}
              row={row}
            />
          ))}
        </ul>
      </GlassPanel>
    </section>
  );
}
