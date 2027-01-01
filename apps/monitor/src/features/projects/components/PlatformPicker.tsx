import type { PlatformId } from "~/features/docs/platform-ids";
import { GUIDE_GROUPS, GUIDES } from "~/features/docs/guides";
import { cn } from "~/ui/class-names";

export function PlatformPicker({
  value,
  onChange,
}: {
  value: PlatformId | null;
  onChange: (platform: PlatformId) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-5">
      <legend className="mb-3 text-sm font-medium">Framework</legend>
      {GUIDE_GROUPS.map((group) => (
        <div key={group} className="flex flex-col gap-2">
          <span className="text-caption text-fg-muted">{group}</span>
          <div className="flex flex-wrap gap-2">
            {GUIDES.filter((guide) => guide.group === group).map((guide) => (
              <button
                key={guide.id}
                type="button"
                aria-pressed={value === guide.id}
                onClick={() => onChange(guide.id as PlatformId)}
                className={cn(
                  "rounded-control border-line bg-surface hover:border-line-strong cursor-pointer border px-3 py-2 text-sm transition-colors",
                  value === guide.id && "border-accent bg-accent/10 text-fg",
                )}
              >
                {guide.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}
