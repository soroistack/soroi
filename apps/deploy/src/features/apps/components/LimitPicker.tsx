import { useState } from "react";
import {
  CUSTOM_LIMIT,
  limitChoiceOf,
} from "~/features/apps/components/settings-form";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";
import { useT } from "~/features/i18n/use-t";

interface LimitPickerProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  presets: readonly number[];
  presetLabel: (preset: number) => string;
  inputMode: "numeric" | "decimal";
  // Shown under the custom input.
  hint: string;
  error?: string;
}

export function LimitPicker({
  id,
  label,
  value,
  onChange,
  presets,
  presetLabel,
  inputMode,
  hint,
  error,
}: LimitPickerProps) {
  const t = useT();
  // Picking Custom keeps the input open even while the typed value equals a preset.
  const [custom, setCustom] = useState(
    () => limitChoiceOf(value, presets) === CUSTOM_LIMIT,
  );
  const choice = custom ? CUSTOM_LIMIT : limitChoiceOf(value, presets);
  const items = [
    ...presets.map((preset) => ({
      value: String(preset),
      label: presetLabel(preset),
    })),
    { value: CUSTOM_LIMIT, label: "Custom…" },
  ];

  return (
    <Field
      label={label}
      hint={choice === CUSTOM_LIMIT ? hint : undefined}
      error={error}
    >
      <div className="flex flex-col gap-2">
        <Select
          id={id}
          items={items}
          value={choice}
          onValueChange={(next) => {
            if (next === CUSTOM_LIMIT) {
              setCustom(true);
              return;
            }
            setCustom(false);
            onChange(next);
          }}
        />
        {choice === CUSTOM_LIMIT ? (
          <Input
            mono
            aria-label={t("apps.limitPicker.customValue", { label })}
            inputMode={inputMode}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        ) : null}
      </div>
    </Field>
  );
}
