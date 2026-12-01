import type { Language } from "~/features/languages/language";
import { cn, inputClasses } from "@soroi/ui";

export function LanguagePicker({
  languages,
  value,
  onChange,
  name,
  className,
}: {
  languages: Language[];
  value: string | null;
  onChange?: (languageId: string | null) => void;
  name?: string;
  className?: string;
}) {
  return (
    <select
      name={name}
      value={value ?? ""}
      onChange={(event) => onChange?.(event.target.value || null)}
      aria-label="Design language"
      className={cn(inputClasses, "h-9", className)}
    >
      <option value="">No design language</option>
      {languages.map((language) => (
        <option key={language.id} value={language.id}>
          {language.name}
        </option>
      ))}
    </select>
  );
}
