import type { TimeFormat } from "@soroi/suite";
import { useState } from "react";
import { timeFormats } from "@soroi/suite";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { setTimeFormat } from "~/features/profile/functions";
import { cn } from "~/ui/class-names";
import { SettingRow } from "~/ui/SettingRow";

export function TimeFormatRow({ timeFormat }: { timeFormat: TimeFormat }) {
  const router = useRouter();
  const [choice, setChoice] = useState(timeFormat);
  const [pending, setPending] = useState(false);

  const pick = async (next: TimeFormat) => {
    if (next === choice) return;
    const before = choice;
    setChoice(next);
    setPending(true);
    const result = await setTimeFormat({ data: { timeFormat: next } }).catch(
      () => null,
    );
    setPending(false);
    if (!result?.ok) {
      setChoice(before);
      toast.error("Could not save. Reload the page and try again.");
      return;
    }
    await router.invalidate();
  };

  return (
    <SettingRow
      label="Time format"
      value="How Soroi Calendar and the other apps show clock times."
      action={
        <div
          role="radiogroup"
          aria-label="Time format"
          className="bg-canvas rounded-control flex gap-1 p-1"
        >
          {timeFormats.map((format) => (
            <button
              key={format.id}
              type="button"
              role="radio"
              aria-checked={choice === format.id}
              disabled={pending}
              onClick={() => void pick(format.id)}
              className={cn(
                "rounded-control text-fg-muted hover:text-fg h-8 cursor-pointer px-3 text-sm transition-colors",
                choice === format.id && "bg-raised text-fg",
              )}
            >
              {format.name}{" "}
              <span className="text-fg-subtle tabular-nums">
                {format.example}
              </span>
            </button>
          ))}
        </div>
      }
    />
  );
}
