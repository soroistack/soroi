import type { MemberColorId } from "@soroi/suite";
import { memberColors } from "@soroi/suite";
import { cn } from "@soroi/ui";
import { hueStyle } from "~/features/calendars/calendar-colors";

export function ColorPicker({
  value,
  onChange,
}: {
  value: MemberColorId;
  onChange: (color: MemberColorId) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">Colour</legend>
      <div className="flex flex-wrap gap-2">
        {memberColors.map((color) => (
          <button
            key={color.id}
            type="button"
            aria-label={color.name}
            aria-pressed={value === color.id}
            onClick={() => onChange(color.id)}
            style={hueStyle(color.id)}
            className={cn(
              "cal-dot size-7 cursor-pointer rounded-full ring-offset-2 ring-offset-(--surface) transition-shadow",
              value === color.id
                ? "ring-fg ring-2"
                : "hover:ring-line-strong hover:ring-2",
            )}
          />
        ))}
      </div>
    </fieldset>
  );
}
