import { Minus, Plus } from "lucide-react";
import { cn } from "../theme/class-names";
import { useFieldControl } from "./field-context";

interface QuantityStepperProps {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  id?: string;
}

export function QuantityStepper({
  value,
  onValueChange,
  min = 0,
  max = 99,
  id,
}: QuantityStepperProps) {
  const control = useFieldControl({ id });
  const set = (next: number) => onValueChange(Math.min(max, Math.max(min, next)));
  const buttonClasses =
    "text-fg-muted hover:bg-muted hover:text-fg flex size-9 cursor-pointer items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="border-line-strong bg-surface rounded-control inline-flex h-9 w-fit items-center overflow-hidden border">
      <button type="button" aria-label="Decrease" disabled={value <= min} onClick={() => set(value - 1)} className={buttonClasses}>
        <Minus className="size-4" />
      </button>
      <input
        {...control}
        inputMode="numeric"
        value={value}
        onFocus={(event) => event.target.select()}
        onChange={(event) => set(Number(event.target.value.replace(/\D/g, "")))}
        className={cn(
          "border-line h-full w-11 border-x bg-transparent text-center text-sm tabular-nums outline-none",
          value === min && "text-fg-subtle",
        )}
      />
      <button type="button" aria-label="Increase" disabled={value >= max} onClick={() => set(value + 1)} className={buttonClasses}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}
