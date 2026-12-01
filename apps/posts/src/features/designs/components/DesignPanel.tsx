import type { DesignSpec } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { TextField, cn, inputClasses } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { DECORS, FONTS, LAYOUTS, SIZES } from "~/features/designs/spec";
import { LAYOUT_LABELS } from "~/features/designs/templates";
import { ColorField } from "~/features/languages/components/ColorField";

const COLOR_FIELDS = [
  { key: "background", label: "Background", hint: "The ground." },
  { key: "ink", label: "Text", hint: "Raised to 3:1 contrast if needed." },
  { key: "accent", label: "Accent", hint: "Button, decor, second line." },
  { key: "accentInk", label: "Text on accent", hint: "Button text." },
] as const;

const selectClasses = cn(inputClasses, "h-9");

// The whole design: layout, decor, type and, without a design language, font and colors.
export function DesignPanel({
  spec,
  language,
  onChange,
}: {
  spec: DesignSpec;
  language: Language | null;
  onChange: (next: DesignSpec) => void;
}) {
  const set = <K extends keyof DesignSpec>(key: K, value: DesignSpec[K]) =>
    onChange({ ...spec, [key]: value });
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold">Design</h2>
      <TextField
        label="Name"
        value={spec.name}
        maxLength={40}
        onChange={(event) => set("name", event.target.value)}
      />
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Layout</span>
          <select
            value={spec.layout}
            onChange={(event) =>
              set("layout", event.target.value as DesignSpec["layout"])
            }
            className={selectClasses}
          >
            {LAYOUTS.map((layout) => (
              <option key={layout} value={layout}>
                {LAYOUT_LABELS[layout]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Decor</span>
          <select
            value={spec.decor}
            onChange={(event) =>
              set("decor", event.target.value as DesignSpec["decor"])
            }
            className={selectClasses}
          >
            {DECORS.map((decor) => (
              <option key={decor} value={decor}>
                {decor[0]!.toUpperCase() + decor.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Headline</span>
          <select
            value={spec.size}
            onChange={(event) =>
              set("size", event.target.value as DesignSpec["size"])
            }
            className={selectClasses}
          >
            {SIZES.map((size) => (
              <option key={size} value={size}>
                {size.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Align</span>
          <select
            value={spec.align}
            onChange={(event) =>
              set("align", event.target.value as DesignSpec["align"])
            }
            className={selectClasses}
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={spec.uppercase}
          onChange={(event) => set("uppercase", event.target.checked)}
          className="accent-accent size-4"
        />
        Uppercase headline
      </label>
      {language ? (
        <p className="text-fg-muted text-caption">
          Font and colors come from the design language{" "}
          <Link
            to="/languages/$languageId"
            params={{ languageId: language.id }}
            className="text-fg underline underline-offset-2"
          >
            {language.name}
          </Link>
          . The background picks the nearest of its colors.
        </p>
      ) : (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Font</span>
            <select
              value={spec.font}
              onChange={(event) =>
                set("font", event.target.value as DesignSpec["font"])
              }
              className={selectClasses}
            >
              {Object.entries(FONTS).map(([id, font]) => (
                <option key={id} value={id}>
                  {font.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-3">
            {COLOR_FIELDS.map((field) => (
              <ColorField
                key={field.key}
                label={field.label}
                hint={field.hint}
                value={spec[field.key]}
                onChange={(value) => set(field.key, value.toLowerCase())}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
