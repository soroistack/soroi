import type { SizeState } from "~/features/designs/layout";
import type { DesignSpec } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { useState } from "react";
import { Button, TextField } from "@soroi/ui";
import { RotateCcw } from "lucide-react";
import { ColorInput } from "~/features/designs/components/ColorInput";
import { formatById } from "~/features/export/formats";

// The whole design, when nothing is selected: name, background, sizes and saving it as a post type.
export function DesignPanel({
  spec,
  language,
  palette,
  sizeName,
  state,
  savingType,
  onChange,
  onResetSize,
  onSaveType,
}: {
  spec: DesignSpec;
  language: Language | null;
  palette: string[];
  sizeName: string;
  state: SizeState;
  savingType: boolean;
  onChange: (next: DesignSpec) => void;
  onResetSize: () => void;
  onSaveType: (name: string) => void;
}) {
  const [typeName, setTypeName] = useState(spec.name);
  const base = formatById(spec.base);
  return (
    <div className="flex flex-col gap-5">
      <TextField
        label="Name"
        key={spec.name}
        defaultValue={spec.name}
        maxLength={40}
        onBlur={(event) => {
          const name = event.target.value.trim();
          if (name && name !== spec.name) onChange({ ...spec, name });
        }}
      />
      <ColorInput
        label="Background"
        value={spec.background}
        language={language}
        palette={palette}
        onChange={(background) =>
          onChange({ ...spec, background: background ?? "$background" })
        }
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Sizes</span>
        <p className="text-fg-muted text-caption">
          You design in the {base.name.toLowerCase()} ({base.width}×
          {base.height}). Other sizes are laid out from it until you change
          them.
        </p>
        {state === "auto" ? (
          <p className="text-fg-muted text-caption">
            {sizeName} is laid out automatically. Move anything to adjust it.
          </p>
        ) : null}
        {state === "adjusted" ? (
          <Button
            size="sm"
            variant="secondary"
            className="self-start"
            onClick={onResetSize}
          >
            <RotateCcw />
            Lay out {sizeName.toLowerCase()} automatically again
          </Button>
        ) : null}
      </div>
      <form
        className="flex flex-col gap-2"
        action={() => {
          if (typeName.trim()) onSaveType(typeName.trim());
        }}
      >
        <span className="text-sm font-medium">Save as a post type</span>
        <p className="text-fg-muted text-caption">
          {language
            ? `New designs in ${language.name} can start from it.`
            : "New designs can start from it."}
        </p>
        <div className="flex gap-2">
          <input
            value={typeName}
            maxLength={40}
            onChange={(event) => setTypeName(event.target.value)}
            aria-label="Post type name"
            className="border-line-strong bg-raised/50 rounded-control h-9 min-w-0 flex-1 border px-3 text-sm"
          />
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            loading={savingType}
          >
            Save
          </Button>
        </div>
      </form>
    </div>
  );
}
