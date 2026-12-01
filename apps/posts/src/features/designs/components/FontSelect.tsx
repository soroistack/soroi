import type { FontRef } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import { cn, inputClasses } from "@soroi/ui";
import { FONTS } from "~/features/designs/spec";

export function FontSelect({
  value,
  language,
  onChange,
}: {
  value: FontRef;
  language: Language | null;
  onChange: (value: FontRef) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">Font</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as FontRef)}
        className={cn(inputClasses, "h-9")}
      >
        <optgroup
          label={
            language ? `Design language: ${language.name}` : "Design language"
          }
        >
          <option value="$headline">
            Headline font
            {language ? ` (${FONTS[language.headlineFont].label})` : ""}
          </option>
          <option value="$body">
            Body font{language ? ` (${FONTS[language.bodyFont].label})` : ""}
          </option>
        </optgroup>
        <optgroup label="All fonts">
          {Object.entries(FONTS).map(([id, font]) => (
            <option key={id} value={id}>
              {font.label}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}
