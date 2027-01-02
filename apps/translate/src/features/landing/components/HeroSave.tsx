import { cn } from "@soroi/ui";
import { Button } from "~/ui/Button";
import { inputClasses } from "~/ui/input-classes";

// The save form of the app, played by the scene.
export function HeroSave({
  open,
  pressed,
}: {
  open: boolean;
  pressed: boolean;
}) {
  return (
    <div
      data-open={open || undefined}
      className="tr-save rounded-panel shadow-menu flex flex-col gap-2.5 p-4"
    >
      <p className="text-caption font-medium">1 text changed</p>
      <p
        className={cn(
          inputClasses,
          "text-fg-subtle flex h-9 items-center px-3",
        )}
      >
        Why? Optional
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
