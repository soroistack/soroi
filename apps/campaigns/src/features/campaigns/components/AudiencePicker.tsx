import { cn } from "@soroi/ui";
import {
  keepPreviousData,
  useQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function AudiencePicker({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
}) {
  const trpc = useTRPC();
  const { data: allTags } = useSuspenseQuery(trpc.contacts.tags.queryOptions());
  const { data: audience } = useQuery({
    ...trpc.contacts.audience.queryOptions({ tags }),
    placeholderData: keepPreviousData,
  });
  // A picked tag stays visible when its last contact is gone.
  const shown = [...new Set([...allTags, ...tags])];
  const choice = (isOn: boolean) =>
    cn(
      "rounded-chip cursor-pointer px-3 py-1.5 text-sm transition-colors",
      isOn
        ? "bg-accent text-accent-ink"
        : "bg-raised/70 text-fg-muted hover:bg-raised hover:text-fg",
    );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-semibold">Who gets it</h2>
        <span className="text-fg-muted text-sm tabular-nums">
          {audience
            ? `${audience.mailable} ${audience.mailable === 1 ? "person" : "people"}`
            : ""}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={!tags.length}
          onClick={() => onChange([])}
          className={choice(!tags.length)}
        >
          Everybody
        </button>
        {shown.map((tag) => {
          const isOn = tags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={isOn}
              onClick={() =>
                onChange(
                  isOn ? tags.filter((item) => item !== tag) : [...tags, tag],
                )
              }
              className={choice(isOn)}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </section>
  );
}
