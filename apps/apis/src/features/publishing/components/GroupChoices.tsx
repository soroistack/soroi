import type { PublishingState } from "~/features/publishing/server/service";
import { ChoiceRow } from "~/features/publishing/components/ChoiceRow";
import { MethodTag } from "~/features/reference/components/MethodTag";

export function GroupChoices({
  group,
  disabled,
  onChoose,
}: {
  group: PublishingState["groups"][number];
  disabled: boolean;
  onChoose: (keys: string[], shown: boolean) => void;
}) {
  const shown = group.endpoints.filter((item) => item.shown).length;
  const all = shown === group.endpoints.length;
  return (
    <div>
      <ChoiceRow
        strong
        checked={all}
        mixed={shown > 0 && !all}
        disabled={disabled}
        note={`${shown} of ${group.endpoints.length}`}
        onChange={() =>
          onChoose(
            group.endpoints.map((item) => item.key),
            !all,
          )
        }
      >
        {group.name}
      </ChoiceRow>
      <div className="pl-7">
        {group.endpoints.map((item) => (
          <ChoiceRow
            key={item.key}
            checked={item.shown}
            disabled={disabled}
            note={item.fresh ? "New, still private" : null}
            onChange={(next) => onChoose([item.key], next)}
          >
            {item.name ? <span>{item.name}</span> : null}
            <span className="flex min-w-0 items-baseline gap-2">
              <MethodTag method={item.method} className="text-xs" />
              <span className="font-mono text-xs wrap-anywhere">
                {item.path}
              </span>
            </span>
          </ChoiceRow>
        ))}
      </div>
    </div>
  );
}
