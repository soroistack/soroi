import type { Memory } from "~/platform/router-types";
import { MemoryCard } from "~/features/memories/components/MemoryCard";

export function MemoriesStrip({ memories }: { memories: Memory[] }) {
  if (memories.length === 0) return null;
  return (
    <section aria-label="On this day" className="flex flex-col gap-3">
      <h2 className="text-fg-muted text-sm font-medium">On this day</h2>
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 md:-mx-6 md:px-6">
        {memories.map((memory) => (
          <MemoryCard key={memory.day} memory={memory} />
        ))}
      </div>
    </section>
  );
}
