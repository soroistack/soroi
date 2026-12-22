import type { PackItem } from "~/features/emojis/components/read-pack";
import { Button, inputClasses } from "@soroi/ui";
import { X } from "lucide-react";

export function PackRow({
  item,
  problem,
  disabled,
  onName,
  onRemove,
}: {
  item: PackItem;
  problem: string | null;
  disabled: boolean;
  onName: (name: string) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-start gap-3 px-1 py-1">
      <img
        src={item.preview}
        alt=""
        className="mt-1 size-8 shrink-0 object-contain"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-1">
          <span className="text-fg-subtle">:</span>
          <input
            value={item.name}
            onChange={(event) => onName(event.target.value)}
            aria-label={`Name for ${item.file}`}
            aria-invalid={problem !== null}
            aria-describedby={problem ? `problem-${item.id}` : undefined}
            disabled={disabled}
            maxLength={34}
            className={`${inputClasses} h-10 flex-1`}
          />
          <span className="text-fg-subtle">:</span>
        </span>
        {problem ? (
          <span
            id={`problem-${item.id}`}
            className="text-danger text-caption px-2"
          >
            {problem}
          </span>
        ) : null}
      </div>
      <span
        title={item.file}
        className="text-fg-subtle text-caption hidden w-40 truncate leading-10 sm:block"
      >
        {item.file}
      </span>
      <Button
        size="icon"
        variant="ghost"
        className="mt-1"
        aria-label={`Leave out ${item.file}`}
        disabled={disabled}
        onClick={onRemove}
      >
        <X />
      </Button>
    </li>
  );
}
