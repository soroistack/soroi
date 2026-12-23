import type { DemoItem } from "~/features/landing/demo-team";
import { useId, useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { Dices } from "lucide-react";
import { generatePassword } from "~/features/items/generate-password";
import { ITEM_KINDS, primaryValue } from "~/features/items/item-kinds";
import { SecretLine } from "~/features/landing/components/SecretLine";

export function RotateRow({
  item,
  cleared,
  editing,
  onEdit,
  onClear,
}: {
  item: DemoItem;
  cleared: boolean;
  editing: boolean;
  onEdit: () => void;
  onClear: () => void;
}) {
  const old = primaryValue(item.data);
  const { field } = ITEM_KINDS[item.data.kind];
  const fieldId = useId();
  const [value, setValue] = useState(old);
  const [same, setSame] = useState(false);

  function change(next: string) {
    setValue(next);
    setSame(false);
  }

  return (
    <li
      data-gone={cleared || undefined}
      inert={cleared}
      className="secrets-row"
    >
      <div className="min-h-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
          <SecretLine item={item} counted />
          <div className="flex gap-1 max-sm:w-full max-sm:pl-8">
            <Button
              size="sm"
              variant="ghost"
              className="px-2"
              onClick={onClear}
            >
              No rotation needed
            </Button>
            <Button size="sm" aria-expanded={editing} onClick={onEdit}>
              Edit
            </Button>
          </div>
        </div>
        <div
          data-gone={!editing || undefined}
          inert={!editing}
          className="secrets-row"
        >
          <form
            className="min-h-0 overflow-hidden"
            onSubmit={(event) => {
              event.preventDefault();
              if (value === old) return setSame(true);
              onClear();
              change(old);
            }}
          >
            <div className="flex flex-col gap-1.5 px-1 pb-4 sm:pl-11">
              <div className="flex items-center justify-between text-sm font-medium">
                <label htmlFor={fieldId}>{field.label}</label>
                {field.multiline ? null : (
                  <button
                    type="button"
                    onClick={() => change(generatePassword())}
                    className="text-fg-muted hover:text-fg flex h-8 cursor-pointer items-center gap-1 font-normal transition-colors duration-150"
                  >
                    <Dices className="size-3.5" />
                    Generate
                  </button>
                )}
              </div>
              <div className="flex items-start gap-2">
                {field.multiline ? (
                  <textarea
                    id={fieldId}
                    value={value}
                    onChange={(event) => change(event.target.value)}
                    rows={2}
                    spellCheck={false}
                    className={cn(inputClasses, "resize-none py-2 font-mono")}
                  />
                ) : (
                  <input
                    id={fieldId}
                    value={value}
                    onChange={(event) => change(event.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    className={cn(inputClasses, "h-10 font-mono")}
                  />
                )}
                <Button type="submit" variant="primary">
                  Save
                </Button>
              </div>
              <p aria-live="polite" className="text-fg-muted text-caption h-5">
                {same ? "Same value as before, so the row stays." : ""}
              </p>
            </div>
          </form>
        </div>
      </div>
    </li>
  );
}
