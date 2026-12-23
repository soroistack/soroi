import type { ReactNode } from "react";
import type { PickerLook } from "~/features/issues/components/picker-trigger";
import type { Label } from "~/features/issues/use-board-data";
import { useState } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { pickerTrigger } from "~/features/issues/components/picker-trigger";
import {
  freeTone,
  LABEL_NAME_MAX,
  newLabelName,
} from "~/features/workspaces/workspaces";
import { useTRPC } from "~/platform/trpc-client";
import { FormError } from "~/ui/FormError";
import { Icon } from "~/ui/Icon";
import { inputClasses } from "~/ui/input-classes";
import { popupClasses, popupItemClasses } from "~/ui/popup-classes";
import { toneDot } from "~/ui/tone-classes";

const NEW = "new";

export function LabelsPicker({
  labels,
  value,
  onChange,
  look = "chip",
  children,
}: {
  labels: Label[];
  value: string[];
  onChange: (labelIds: string[]) => void;
  look?: PickerLook;
  // Replaces the default trigger content, like the icons on a board card.
  children?: ReactNode;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const create = useMutation(trpc.workspaces.createLabel.mutationOptions());
  const [query, setQuery] = useState("");
  const picked = labels.filter((l) => value.includes(l.id));
  const newName = newLabelName(query, labels);
  const items: Label[] = newName
    ? [...labels, { id: NEW, name: newName, tone: freeTone(labels) }]
    : labels;

  const pick = (next: Label[]) => {
    const added = next.find((l) => l.id === NEW);
    if (!added) {
      onChange(next.map((l) => l.id));
      return;
    }
    create.mutate(
      { name: added.name, tone: added.tone },
      {
        onSuccess: (created) => {
          if (created) onChange([...value, created.id]);
          void queryClient.invalidateQueries({
            queryKey: trpc.workspaces.overview.queryKey(),
          });
        },
      },
    );
  };

  return (
    <Combobox.Root
      multiple
      autoHighlight
      items={items}
      value={picked}
      onValueChange={pick}
      isItemEqualToValue={(a, b) => a.id === b.id}
      itemToStringLabel={(l) => l.name}
      inputValue={query}
      onInputValueChange={setQuery}
      onOpenChange={(open) => {
        if (open && create.isError) create.reset();
      }}
      readOnly={create.isPending}
    >
      <Combobox.Trigger
        className={pickerTrigger[look]}
        aria-label="Change labels"
      >
        {children ??
          (picked.length === 0 ? (
            <>
              <Icon name="tag" className="size-3.5" />
              <span>Labels</span>
            </>
          ) : (
            <>
              <span className="flex -space-x-0.5" aria-hidden>
                {picked.slice(0, 4).map((l) => (
                  <span
                    key={l.id}
                    className={`ring-surface size-2 rounded-full ring-2 ${toneDot[l.tone]}`}
                  />
                ))}
              </span>
              <span className="truncate">
                {picked.map((l) => l.name).join(", ")}
              </span>
            </>
          ))}
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={6} align="start" className="z-50">
          <Combobox.Popup
            className={`${popupClasses} w-60`}
            aria-label="Labels"
          >
            <Combobox.Input
              placeholder="Find or create a label"
              aria-label="Find or create a label"
              maxLength={LABEL_NAME_MAX}
              className={`${inputClasses} h-8 w-full`}
            />
            <Combobox.List className="mt-1 max-h-64 overflow-y-auto empty:hidden">
              {(label: Label) => (
                <Combobox.Item
                  key={label.id}
                  value={label}
                  className={popupItemClasses}
                >
                  {label.id === NEW ? (
                    <>
                      <Icon name="plus" className="size-3.5" />
                      <span className="min-w-0 flex-1 truncate">
                        Create "{label.name}"
                      </span>
                      <span
                        aria-hidden
                        className={`size-2 rounded-full ${toneDot[label.tone]}`}
                      />
                    </>
                  ) : (
                    <>
                      <span
                        aria-hidden
                        className={`size-2 rounded-full ${toneDot[label.tone]}`}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {label.name}
                      </span>
                      <Combobox.ItemIndicator>
                        <Icon
                          name="check"
                          className="text-accent-fg size-3.5"
                        />
                      </Combobox.ItemIndicator>
                    </>
                  )}
                </Combobox.Item>
              )}
            </Combobox.List>
            <FormError message={create.error?.message ?? ""} />
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
