import { cn } from "@soroi/ui";
import { Button } from "~/ui/Button";
import { inputClasses } from "~/ui/input-classes";

// The save form of the app, played by the scene.
export function HeroSave({
  open,
  count,
  message,
  typed,
  pressed,
  className,
}: {
  open: boolean;
  count: number;
  message: string;
  typed: number;
  pressed: boolean;
  className?: string;
}) {
  return (
    <div
      data-open={open || undefined}
      className={cn(
        "tr-save rounded-panel shadow-menu flex flex-col gap-2.5 p-4",
        className,
      )}
    >
      <p className="text-caption font-medium">
        {count === 1 ? "1 text changed" : `${count} texts changed`}
      </p>
      <p className={cn(inputClasses, "flex h-9 items-center overflow-hidden")}>
        <span className="whitespace-nowrap">{message.slice(0, typed)}</span>
        <span className="trail-caret shrink-0" />
      </p>
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm">
          Discard
        </Button>
        <Button
          variant="primary"
          size="sm"
          className={pressed ? "scale-90" : undefined}
        >
          Save
        </Button>
      </div>
    </div>
  );
}
